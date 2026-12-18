-- =============================================================================
-- Sama Dahira : notifications sur les téléphones (à exécuter après 007_affiches_projets.sql)
--
--   - abonnements_push : les téléphones qui ont accepté les notifications ;
--   - notifications : file d'attente, remplie automatiquement par la base
--       annonce publiée, événement ajouté, cotisation confirmée ou rejetée,
--       paiement enregistré par le trésorier, bon de décaissement remis à un membre ;
--   - preparer_rappels() : ajoute à la file les rappels du jour (veille d'un événement,
--     Dahira de la semaine, cotisations à régler), une seule fois chacun ;
--   - la fonction serveur « notifier » vide la file et envoie les notifications.
--     Elle est appelée chaque minute par une tâche programmée (voir la fin de ce fichier).
-- Le script peut être relancé sans risque.
-- =============================================================================

-- ---------- Téléphones abonnés ----------
create table if not exists public.abonnements_push (
  id uuid primary key default gen_random_uuid(),
  membre_id uuid not null references public.membres (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  cree_le timestamptz not null default now()
);
create index if not exists abonnements_membre on public.abonnements_push (membre_id);
alter table public.abonnements_push enable row level security;  -- accès seulement par les fonctions ci-dessous

-- Un téléphone appartient au membre connecté (un téléphone partagé passe au dernier connecté)
create or replace function public.enregistrer_abonnement(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid := public.mon_membre_id();
begin
  if v is null then raise exception 'Session expirée. Reconnectez-vous.'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'Abonnement invalide.'; end if;
  insert into abonnements_push (membre_id, endpoint, p256dh, auth) values (v, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set membre_id = v, p256dh = excluded.p256dh, auth = excluded.auth;
end
$$;

create or replace function public.retirer_abonnement(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from abonnements_push where endpoint = p_endpoint and membre_id = public.mon_membre_id()
$$;

-- ---------- Réglages des rappels (Bureau > Paramètres) ----------
create table if not exists public.reglages_notifications (
  id int primary key default 1 check (id = 1),
  heure_envoi int not null default 10 check (heure_envoi between 0 and 23),  -- heure des rappels (heure du Sénégal)
  veille_actif boolean not null default true,                                -- la veille de chaque événement
  hebdo_actif boolean not null default true,                                 -- le Dahira de la semaine
  hebdo_jour int not null default 5 check (hebdo_jour between 1 and 7),      -- 1 = lundi … 5 = vendredi … 7 = dimanche
  hebdo_heure text check (hebdo_heure ~ '^\d{1,2}:\d{2}$'),                  -- heure du Dahira, affichée dans le rappel
  retard_actif boolean not null default true                                 -- cotisations à régler, le jour du Dahira
);
insert into public.reglages_notifications (id) values (1) on conflict (id) do nothing;
alter table public.reglages_notifications enable row level security;
grant select, update on public.reglages_notifications to authenticated;
grant all on public.reglages_notifications to service_role;
drop policy if exists reglages_notif_lecture on public.reglages_notifications;
drop policy if exists reglages_notif_ecriture on public.reglages_notifications;
create policy reglages_notif_lecture on public.reglages_notifications for select to authenticated using (public.est_membre());
create policy reglages_notif_ecriture on public.reglages_notifications for update to authenticated
  using (public.a_droit('parametres')) with check (public.a_droit('parametres'));

-- ---------- File d'attente ----------
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  type text not null,            -- annonce, evenement, veille, hebdo, retard, cotisation, paiement, bon
  ref uuid,                      -- annonce, événement, cotisation ou bon concerné
  membre_id uuid references public.membres (id) on delete cascade,  -- null : tous les membres
  donnees jsonb,
  cree_le timestamptz not null default now(),
  pris_le timestamptz,
  resultat text
);
create index if not exists notifications_a_envoyer on public.notifications (id) where pris_le is null;
alter table public.notifications enable row level security;  -- aucun accès direct

-- Rappels déjà préparés (évite les doublons)
create table if not exists public.rappels_envoyes (
  cle text primary key,
  le timestamptz not null default now()
);
alter table public.rappels_envoyes enable row level security;

-- ---------- Remplissage automatique de la file ----------
create or replace function public.notifier_nouveau() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'annonces' then
    insert into notifications (type, ref) values ('annonce', new.id);
  elsif tg_table_name = 'evenements' then
    insert into notifications (type, ref) values ('evenement', new.id);
  elsif tg_table_name = 'decaissements' then
    if new.beneficiaire_id is not null and new.beneficiaire_id is distinct from new.cree_par then
      insert into notifications (type, ref, membre_id) values ('bon', new.id, new.beneficiaire_id);
    end if;
  elsif tg_table_name = 'cotisations' then
    if tg_op = 'INSERT' and new.statut = 'confirme' then
      insert into notifications (type, ref, membre_id) values ('paiement', new.id, new.membre_id);
    elsif tg_op = 'UPDATE' and old.statut = 'en_attente' and new.statut in ('confirme', 'rejete') then
      insert into notifications (type, ref, membre_id) values ('cotisation', new.id, new.membre_id);
    end if;
  end if;
  return null;
end
$$;

drop trigger if exists notifier_annonce on public.annonces;
create trigger notifier_annonce after insert on public.annonces for each row execute function public.notifier_nouveau();
drop trigger if exists notifier_evenement on public.evenements;
create trigger notifier_evenement after insert on public.evenements for each row execute function public.notifier_nouveau();
drop trigger if exists notifier_bon on public.decaissements;
create trigger notifier_bon after insert on public.decaissements for each row execute function public.notifier_nouveau();
drop trigger if exists notifier_cotisation on public.cotisations;
create trigger notifier_cotisation after insert or update of statut on public.cotisations for each row execute function public.notifier_nouveau();

-- ---------- Rappels du jour ----------
create or replace function public.preparer_rappels() returns int
language plpgsql security definer set search_path = public as $$
declare
  r reglages_notifications;
  maintenant timestamp := now() at time zone 'Africa/Dakar';
  jour date := (now() at time zone 'Africa/Dakar')::date;
  n int := 0;
  k int;
  e record;
begin
  select * into r from reglages_notifications where id = 1;
  if r.id is null or extract(hour from maintenant) < r.heure_envoi then return 0; end if;

  -- La veille de chaque événement (sauf s'il vient d'être annoncé)
  if r.veille_actif then
    for e in select id from evenements
             where (debut at time zone 'Africa/Dakar')::date = jour + 1 and created_at < now() - interval '12 hours' loop
      insert into rappels_envoyes (cle) values ('veille-' || e.id) on conflict do nothing;
      if found then insert into notifications (type, ref) values ('veille', e.id); n := n + 1; end if;
    end loop;
  end if;

  if extract(isodow from jour) = r.hebdo_jour then
    -- Le Dahira de la semaine
    if r.hebdo_actif then
      insert into rappels_envoyes (cle) values ('hebdo-' || jour) on conflict do nothing;
      if found then insert into notifications (type, donnees) values ('hebdo', jsonb_build_object('heure', r.hebdo_heure)); n := n + 1; end if;
    end if;
    -- Cotisations à régler (membres abonnés seulement)
    if r.retard_actif then
      insert into rappels_envoyes (cle) values ('retard-' || jour) on conflict do nothing;
      if found then
        insert into notifications (type, membre_id, donnees)
        select 'retard', s.membre_id, jsonb_build_object('reste', s.reste)
        from (
          select m.id as membre_id,
                 sum(greatest(u.montant * public.nb_echeances(t.frequence, t.debut, t.fin, m.date_adhesion)
                              - coalesce(p.paye, 0) - coalesce(p.attente, 0), 0)) as reste
          from membres m
          cross join types_cotisation t
          cross join lateral (select coalesce((t.montants_categorie ->> m.categorie_id::text)::numeric, t.montant) as montant) u
          left join lateral (
            select sum(c.montant) filter (where c.statut = 'confirme') as paye,
                   sum(c.montant) filter (where c.statut = 'en_attente') as attente
            from cotisations c where c.membre_id = m.id and c.type_id = t.id
          ) p on true
          where m.actif and t.actif and exists (select 1 from abonnements_push a where a.membre_id = m.id)
          group by m.id
        ) s
        where s.reste > 0;
        get diagnostics k = row_count;
        n := n + k;
      end if;
    end if;
  end if;
  return n;
end
$$;

-- La fonction serveur prend les notifications à envoyer (chacune une seule fois)
create or replace function public.prendre_notifications(p_limite int default 100) returns setof public.notifications
language plpgsql security definer set search_path = public as $$
begin
  delete from notifications where pris_le < now() - interval '30 days';
  delete from rappels_envoyes where le < now() - interval '60 days';
  return query
    update notifications set pris_le = now()
    where id in (select id from notifications where pris_le is null order by id limit p_limite for update skip locked)
    returning *;
end
$$;

create or replace function public.noter_notification(p_id bigint, p_resultat text) returns void
language sql security definer set search_path = public as $$
  update notifications set resultat = left(p_resultat, 300) where id = p_id
$$;

-- ---------- Droits ----------
revoke all on function public.enregistrer_abonnement(text, text, text) from public, anon;
revoke all on function public.retirer_abonnement(text) from public, anon;
grant execute on function public.enregistrer_abonnement(text, text, text) to authenticated;
grant execute on function public.retirer_abonnement(text) to authenticated;
-- Réservées à la fonction serveur (clé secrète)
revoke all on function public.preparer_rappels() from public, anon, authenticated;
revoke all on function public.prendre_notifications(int) from public, anon, authenticated;
revoke all on function public.noter_notification(bigint, text) from public, anon, authenticated;
revoke all on function public.notifier_nouveau() from public, anon, authenticated;
grant execute on function public.preparer_rappels() to service_role;
grant execute on function public.prendre_notifications(int) to service_role;
grant execute on function public.noter_notification(bigint, text) to service_role;
grant all on public.abonnements_push, public.notifications, public.rappels_envoyes to service_role;
