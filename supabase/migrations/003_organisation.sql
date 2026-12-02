-- =============================================================================
-- Sama Dahira : organisation réglable depuis l'application (à exécuter après 002_droits.sql)
--
--   - postes du bureau (Président, Secrétaire général, Trésorier…) et leurs droits ;
--   - commissions, avec dirigeant 🎩 et adjoint ;
--   - catégories de membres (Homme, Femme, Enfant…) ;
--   - règles de cotisation (montant, fréquence) et calcul « à jour / en retard » ;
--   - historique des postes (qui a occupé quel poste, et quand) ;
--   - enregistrement d'un paiement en espèces par la trésorerie.
--
-- Le script peut être exécuté sur une base existante : les anciens rôles sont convertis en postes.
-- Il remplace l'ancien 003_dirigeant.sql (qu'il ait été exécuté ou non).
-- =============================================================================

-- ---------- Nouvelles tables ----------
create table if not exists public.postes (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique,
  description text,
  ordre int not null default 0,
  droit_membres boolean not null default false,      -- ajouter, modifier, désactiver les membres
  droit_publication boolean not null default false,  -- annonces, événements, projets, documents
  droit_finances boolean not null default false,     -- voir toutes les cotisations (lecture seule)
  droit_tresorerie boolean not null default false,   -- confirmer, enregistrer des paiements, numéros officiels
  droit_parametres boolean not null default false,   -- postes, commissions, règles de cotisation, nominations
  created_at timestamptz not null default now()
);

create table if not exists public.commissions (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique,
  description text,
  ordre int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique,
  ordre int not null default 0
);

create table if not exists public.types_cotisation (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  description text,
  montant numeric(14, 0) not null default 0 check (montant >= 0),
  -- hebdomadaire, mensuelle, annuelle, ou adhesion (une seule fois, pour les membres inscrits à partir de « debut »)
  frequence text not null default 'mensuelle' check (frequence in ('hebdomadaire', 'mensuelle', 'annuelle', 'adhesion')),
  debut date not null default current_date,   -- première échéance (pour « hebdomadaire » : fixe aussi le jour de la semaine)
  fin date,                                   -- dernière échéance (facultatif)
  montants_categorie jsonb not null default '{}'::jsonb,  -- { "<id catégorie>": montant } : montant différent selon la catégorie
  actif boolean not null default true,
  ordre int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.historique_postes (
  id uuid primary key default gen_random_uuid(),
  membre_id uuid not null references public.membres (id) on delete cascade,
  membre_nom text not null,
  poste_nom text not null,
  debut date not null default current_date,
  fin date
);
create index if not exists historique_postes_membre on public.historique_postes (membre_id);

-- ---------- Nouvelles colonnes ----------
alter table public.membres add column if not exists dirigeant boolean not null default false; -- ancien 003, conservé pour la conversion
alter table public.membres add column if not exists poste_id uuid references public.postes (id) on delete set null;
alter table public.membres add column if not exists commission_id uuid references public.commissions (id) on delete set null;
alter table public.membres add column if not exists responsabilite text check (responsabilite in ('dirigeant', 'adjoint'));
alter table public.membres add column if not exists categorie_id uuid references public.categories (id) on delete set null;
create index if not exists membres_commission on public.membres (commission_id);

alter table public.cotisations add column if not exists type_id uuid references public.types_cotisation (id) on delete restrict;
create index if not exists cotisations_type on public.cotisations (membre_id, type_id, statut);

comment on column public.membres.role is 'Obsolète : les droits viennent maintenant de poste_id (table postes).';
comment on column public.membres.commission is 'Obsolète : remplacé par commission_id.';
comment on column public.membres.dirigeant is 'Obsolète : remplacé par responsabilite.';

-- ---------- Historique des postes (rempli automatiquement) ----------
create or replace function public.tracer_poste() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.poste_id is not distinct from old.poste_id then return new; end if;
  update historique_postes set fin = current_date where membre_id = new.id and fin is null;
  if new.poste_id is not null then
    insert into historique_postes (membre_id, membre_nom, poste_nom)
    select new.id, new.prenom || ' ' || new.nom, p.nom from postes p where p.id = new.poste_id;
  end if;
  return new;
end
$$;
drop trigger if exists membres_tracer_poste on public.membres;
create trigger membres_tracer_poste after insert or update of poste_id on public.membres
  for each row execute function public.tracer_poste();

-- ---------- Valeurs de départ (toutes modifiables dans l'application) ----------
insert into public.postes (nom, description, ordre, droit_membres, droit_publication, droit_finances, droit_tresorerie, droit_parametres) values
  ('Administrateur de l''application', 'Installe et règle l''application. Tous les droits.', 0, true, true, true, true, true),
  ('Diawrigne (Président)', 'Dirige le Dahira.', 1, true, true, true, false, true),
  ('Secrétaire général', 'Accepte les nouveaux membres, convoque les réunions, rédige les comptes rendus.', 2, true, true, true, false, true),
  ('Trésorier', 'Reçoit l''argent et confirme les cotisations.', 3, false, false, true, true, false),
  ('Commissaire aux comptes', 'Contrôle les comptes, sans pouvoir les modifier.', 4, false, false, true, false, false),
  ('Membre du bureau', 'Publie les annonces et gère les membres.', 5, true, true, false, false, false)
on conflict (nom) do nothing;

insert into public.commissions (nom, ordre) values
  ('Café gui', 1), ('Organisation', 2), ('Sonorisation', 3), ('Finance', 4),
  ('Culturelle', 5), ('Audio & visuel', 6), ('Administration', 7)
on conflict (nom) do nothing;
-- Commissions déjà saisies sur les fiches, absentes de la liste ci-dessus
insert into public.commissions (nom, ordre)
  select distinct trim(commission), 99 from public.membres where coalesce(trim(commission), '') <> ''
on conflict (nom) do nothing;

insert into public.categories (nom, ordre) values ('Homme', 1), ('Femme', 2), ('Enfant', 3)
on conflict (nom) do nothing;

-- Règles indiquées dans le questionnaire : créées DÉSACTIVÉES, à vérifier puis activer dans Paramètres
insert into public.types_cotisation (nom, description, montant, frequence, debut, actif, ordre)
select v.nom, v.description, v.montant, v.frequence, v.debut, false, v.ordre
from (values
  ('Cotisation du vendredi', 'Chaque vendredi', 100::numeric, 'hebdomadaire',
     current_date - ((extract(isodow from current_date)::int + 2) % 7), 1),   -- dernier vendredi
  ('Cotisation mensuelle', 'Chaque mois', 1000::numeric, 'mensuelle', date_trunc('month', current_date)::date, 2),
  ('Frais d''adhésion', 'Une seule fois, à l''inscription', 200::numeric, 'adhesion', current_date, 3)
) as v (nom, description, montant, frequence, debut, ordre)
where not exists (select 1 from public.types_cotisation);

-- ---------- Conversion des anciennes données ----------
-- Anciens rôles : trésorier et contrôleur avaient tous les droits, ils deviennent administrateurs.
update public.membres set poste_id = (select id from public.postes where nom = 'Administrateur de l''application')
  where poste_id is null and role in ('tresorier', 'controleur');
update public.membres set poste_id = (select id from public.postes where nom = 'Membre du bureau')
  where poste_id is null and role = 'bureau';
update public.membres m set commission_id = c.id
  from public.commissions c where m.commission_id is null and c.nom = trim(m.commission);
update public.membres set responsabilite = 'dirigeant'
  where responsabilite is null and dirigeant and commission_id is not null;

-- ---------- Garde-fous ----------
-- Il doit toujours rester au moins un membre actif avec le droit « Paramètres »,
-- sinon plus personne ne pourrait régler l'application.
create or replace function public.garder_admin_membre() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.actif and exists (select 1 from postes where id = old.poste_id and droit_parametres)
     and not (new.actif and exists (select 1 from postes where id = new.poste_id and droit_parametres))
     and not exists (select 1 from membres m join postes p on p.id = m.poste_id
                     where m.actif and p.droit_parametres and m.id <> new.id) then
    raise exception 'Il doit rester au moins un membre actif avec le droit « Paramètres ». Nommez d''abord quelqu''un d''autre.';
  end if;
  return new;
end
$$;
drop trigger if exists membres_garder_admin on public.membres;
create trigger membres_garder_admin after update of poste_id, actif on public.membres
  for each row execute function public.garder_admin_membre();

create or replace function public.garder_admin_poste() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if tg_op = 'DELETE' then
    select count(*) into n from membres where poste_id = old.id;
    if n > 0 then
      raise exception 'Ce poste est encore attribué à % membre(s). Retirez-le d''abord de leur fiche.', n;
    end if;
    return old;
  end if;
  if old.droit_parametres and not new.droit_parametres
     and exists (select 1 from membres where poste_id = old.id and actif)
     and not exists (select 1 from membres m join postes p on p.id = m.poste_id
                     where m.actif and p.droit_parametres and p.id <> old.id) then
    raise exception 'Il doit rester au moins un membre actif avec le droit « Paramètres ».';
  end if;
  return new;
end
$$;
drop trigger if exists postes_garder_admin on public.postes;
create trigger postes_garder_admin before update or delete on public.postes
  for each row execute function public.garder_admin_poste();

-- ---------- Droits ----------
-- a_droit('membres' | 'publication' | 'finances' | 'tresorerie' | 'parametres')
-- « parametres » comprend « membres » ; « tresorerie » comprend « finances ».
create or replace function public.a_droit(p_droit text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case p_droit
      when 'membres' then p.droit_membres or p.droit_parametres
      when 'publication' then p.droit_publication
      when 'finances' then p.droit_finances or p.droit_tresorerie
      when 'tresorerie' then p.droit_tresorerie
      when 'parametres' then p.droit_parametres
      else false end
    from membres m join postes p on p.id = m.poste_id
    where m.user_id = auth.uid() and m.actif), false)
$$;

-- Commission dont je suis dirigeant ou adjoint (null sinon)
create or replace function public.ma_commission_responsable() returns uuid
language sql stable security definer set search_path = public as $$
  select commission_id from membres where user_id = auth.uid() and actif and responsabilite is not null
$$;

-- Les anciennes fonctions restent utilisées par les règles existantes
create or replace function public.est_bureau() returns boolean
language sql stable as $$ select public.a_droit('publication') $$;
create or replace function public.est_tresorerie() returns boolean
language sql stable as $$ select public.a_droit('tresorerie') $$;

-- Fiches des membres : chacun voit la sienne ; les gestionnaires et la trésorerie voient tout ;
-- un dirigeant ou un adjoint voit les membres de sa commission.
drop policy if exists membres_lecture on public.membres;
create policy membres_lecture on public.membres for select to authenticated using (
  user_id = auth.uid() or public.a_droit('membres') or public.a_droit('finances')
  or (commission_id is not null and commission_id = public.ma_commission_responsable()));

drop policy if exists infos_ecriture on public.infos_cotisation;
create policy infos_ecriture on public.infos_cotisation for all to authenticated
  using (public.a_droit('tresorerie')) with check (public.a_droit('tresorerie'));

drop policy if exists cotisations_lecture on public.cotisations;
create policy cotisations_lecture on public.cotisations for select to authenticated
  using (membre_id = public.mon_membre_id() or public.a_droit('finances'));

drop policy if exists recus_lecture on storage.objects;
create policy recus_lecture on storage.objects for select to authenticated
  using (bucket_id = 'recus' and ((storage.foldername(name))[1] = auth.uid()::text or public.a_droit('finances')));

-- Nouvelles tables : lecture par les membres, modification avec le droit « Paramètres »
alter table public.postes enable row level security;
alter table public.commissions enable row level security;
alter table public.categories enable row level security;
alter table public.types_cotisation enable row level security;
alter table public.historique_postes enable row level security;

drop policy if exists postes_lecture on public.postes;
drop policy if exists postes_ecriture on public.postes;
create policy postes_lecture on public.postes for select to authenticated using (public.est_membre());
create policy postes_ecriture on public.postes for all to authenticated
  using (public.a_droit('parametres')) with check (public.a_droit('parametres'));

drop policy if exists commissions_lecture on public.commissions;
drop policy if exists commissions_ecriture on public.commissions;
create policy commissions_lecture on public.commissions for select to authenticated using (public.est_membre());
create policy commissions_ecriture on public.commissions for all to authenticated
  using (public.a_droit('parametres')) with check (public.a_droit('parametres'));

drop policy if exists categories_lecture on public.categories;
drop policy if exists categories_ecriture on public.categories;
create policy categories_lecture on public.categories for select to authenticated using (public.est_membre());
create policy categories_ecriture on public.categories for all to authenticated
  using (public.a_droit('parametres')) with check (public.a_droit('parametres'));

drop policy if exists types_lecture on public.types_cotisation;
drop policy if exists types_ecriture on public.types_cotisation;
create policy types_lecture on public.types_cotisation for select to authenticated using (public.est_membre());
create policy types_ecriture on public.types_cotisation for all to authenticated
  using (public.a_droit('parametres')) with check (public.a_droit('parametres'));

drop policy if exists historique_lecture on public.historique_postes;
create policy historique_lecture on public.historique_postes for select to authenticated using (public.est_membre());

-- ---------- Fonctions appelées par l'application ----------
-- Annuaire : le numéro apparaît si le membre l'accepte, pour les gestionnaires,
-- et pour le dirigeant ou l'adjoint de sa commission.
drop function if exists public.annuaire();
create function public.annuaire()
returns table (id uuid, prenom text, nom text, telephone text, quartier text, commission_id uuid, poste_id uuid,
               responsabilite text, categorie_id uuid, telephone_visible boolean, date_adhesion date)
language sql stable security definer set search_path = public as $$
  select m.id, m.prenom, m.nom,
         case when m.telephone_visible or m.user_id = auth.uid() or public.a_droit('membres')
                   or (m.commission_id is not null and m.commission_id = public.ma_commission_responsable())
              then m.telephone end,
         m.quartier, m.commission_id, m.poste_id, m.responsabilite, m.categorie_id, m.telephone_visible, m.date_adhesion
  from membres m
  where m.actif and public.est_membre()
  order by m.prenom, m.nom
$$;

-- Nombre d'échéances d'une règle de cotisation pour un membre inscrit le p_depuis
create or replace function public.nb_echeances(p_freq text, p_debut date, p_fin date, p_depuis date) returns int
language sql stable set search_path = public as $$
  select case
    when p_debut > current_date then 0
    when p_freq = 'adhesion' then case when coalesce(p_depuis, p_debut) >= p_debut then 1 else 0 end
    else (
      select count(*)::int
      from generate_series(p_debut::timestamp, least(current_date, coalesce(p_fin, current_date))::timestamp,
             case p_freq when 'hebdomadaire' then interval '1 week' when 'annuelle' then interval '1 year' else interval '1 month' end) g
      where g::date >= coalesce(p_depuis, p_debut))
  end
$$;

-- Situation de chaque membre pour chaque règle active : dû, payé (confirmé), en attente.
-- Un membre ne voit que la sienne ; dirigeant et adjoint voient leur commission ; la trésorerie voit tout.
create or replace function public.situation_cotisations(p_membre uuid default null)
returns table (membre_id uuid, prenom text, nom text, commission_id uuid, type_id uuid,
               montant_unitaire numeric, nb_echeances int, du numeric, paye numeric, en_attente numeric)
language sql stable security definer set search_path = public as $$
  select m.id, m.prenom, m.nom, m.commission_id, t.id,
         u.montant, n.nb, u.montant * n.nb,
         coalesce(p.confirme, 0), coalesce(p.attente, 0)
  from membres m
  cross join types_cotisation t
  cross join lateral (select coalesce((t.montants_categorie ->> m.categorie_id::text)::numeric, t.montant) as montant) u
  cross join lateral (select public.nb_echeances(t.frequence, t.debut, t.fin, m.date_adhesion) as nb) n
  left join lateral (
    select sum(c.montant) filter (where c.statut = 'confirme') as confirme,
           sum(c.montant) filter (where c.statut = 'en_attente') as attente
    from cotisations c where c.membre_id = m.id and c.type_id = t.id
  ) p on true
  where m.actif and t.actif
    and (p_membre is null or m.id = p_membre)
    and (m.user_id = auth.uid()
         or public.a_droit('finances')
         or (m.commission_id is not null and m.commission_id = public.ma_commission_responsable()))
  order by m.prenom, m.nom, t.ordre
$$;

-- Confirmation / rejet d'une cotisation par la trésorerie (trace de qui a validé)
create or replace function public.valider_cotisation(p_id uuid, p_statut public.statut_cotisation, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_moi membres;
begin
  select * into v_moi from membres where user_id = auth.uid() and actif;
  if v_moi.id is null or not public.a_droit('tresorerie') then
    raise exception 'Action réservée à la trésorerie';
  end if;
  update cotisations set
    statut = p_statut,
    note = coalesce(p_note, note),
    confirme_par = case when p_statut = 'en_attente' then null else v_moi.id end,
    confirme_par_nom = case when p_statut = 'en_attente' then null else v_moi.prenom || ' ' || v_moi.nom end,
    confirme_le = case when p_statut = 'en_attente' then null else now() end
  where id = p_id;
  if not found then raise exception 'Cotisation introuvable'; end if;
end
$$;

-- Paiement reçu en main propre (espèces…) : enregistré directement comme confirmé par la trésorerie
create or replace function public.enregistrer_paiement(
  p_membre uuid, p_montant numeric, p_date date, p_type uuid default null, p_projet uuid default null,
  p_moyen text default null, p_reference text default null, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_moi membres;
begin
  select * into v_moi from membres where user_id = auth.uid() and actif;
  if v_moi.id is null or not public.a_droit('tresorerie') then
    raise exception 'Action réservée à la trésorerie';
  end if;
  if p_montant is null or p_montant <= 0 then raise exception 'Montant invalide'; end if;
  if not exists (select 1 from membres where id = p_membre) then raise exception 'Membre introuvable'; end if;
  insert into cotisations (membre_id, montant, date_paiement, type_id, projet_id, moyen, reference, note,
                           statut, confirme_par, confirme_par_nom, confirme_le)
  values (p_membre, p_montant, coalesce(p_date, current_date), p_type, p_projet,
          nullif(trim(p_moyen), ''), nullif(trim(p_reference), ''), nullif(trim(p_note), ''),
          'confirme', v_moi.id, v_moi.prenom || ' ' || v_moi.nom, now());
end
$$;

revoke execute on function public.annuaire() from public, anon;
revoke execute on function public.situation_cotisations(uuid) from public, anon;
revoke execute on function public.enregistrer_paiement(uuid, numeric, date, uuid, uuid, text, text, text) from public, anon;
grant execute on function public.annuaire() to authenticated;
grant execute on function public.situation_cotisations(uuid) to authenticated;
grant execute on function public.enregistrer_paiement(uuid, numeric, date, uuid, uuid, text, text, text) to authenticated;

-- ---------- Accès aux nouvelles tables ----------
grant select, insert, update, delete on public.postes, public.commissions, public.categories, public.types_cotisation to authenticated;
grant select on public.historique_postes to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
