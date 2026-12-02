-- =============================================================================
-- Sama Dahira : caisse, bons de décaissement et reçus (à exécuter après 003_organisation.sql)
--
--   - journal de caisse : entrées (cotisations confirmées, autres entrées) et sorties (décaissements) ;
--   - bons de décaissement numérotés (BD-2026-0001), confirmés par le bénéficiaire depuis son compte,
--     justifiés par les photos des factures, avec reliquat éventuel ;
--   - reçus numérotés (RC-2026-0001) pour chaque cotisation confirmée ;
--   - vérification d'un document par son code (QR code imprimé sur le document).
-- Les opérations passent par des fonctions qui vérifient les droits et gardent la trace de qui a fait quoi.
-- =============================================================================

-- ---------- Numérotation annuelle ----------
create table if not exists public.compteurs (
  cle text primary key,
  valeur int not null default 0
);
alter table public.compteurs enable row level security;  -- aucun accès direct

create or replace function public.prochain_numero(p_prefixe text, p_date date default current_date) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_annee text := to_char(coalesce(p_date, current_date), 'YYYY');
  v int;
begin
  insert into compteurs (cle, valeur) values (p_prefixe || '-' || v_annee, 1)
  on conflict (cle) do update set valeur = compteurs.valeur + 1
  returning valeur into v;
  return p_prefixe || '-' || v_annee || '-' || lpad(v::text, 4, '0');
end
$$;

create or replace function public.code_verification() returns text
language sql volatile as $$ select substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) $$;

-- ---------- Reçus de cotisation ----------
alter table public.cotisations add column if not exists numero_recu text unique;
alter table public.cotisations add column if not exists code_verif text;

-- Reçus des cotisations déjà confirmées, dans l'ordre de confirmation
do $$
declare c record;
begin
  for c in select id, coalesce(confirme_le, created_at) as quand from public.cotisations
           where statut = 'confirme' and numero_recu is null order by coalesce(confirme_le, created_at) loop
    update public.cotisations set numero_recu = public.prochain_numero('RC', c.quand::date), code_verif = public.code_verification()
    where id = c.id;
  end loop;
end $$;

-- ---------- Décaissements ----------
create table if not exists public.decaissements (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  code_verif text not null default public.code_verification(),
  date_decaissement date not null default current_date,
  montant numeric(14, 0) not null check (montant > 0),
  moyen text,
  motif text not null,
  commission_id uuid references public.commissions (id) on delete set null,
  projet_id uuid references public.projets (id) on delete set null,     -- événement ou collecte concerné
  beneficiaire_id uuid references public.membres (id) on delete set null,  -- membre qui reçoit l'argent
  beneficiaire_nom text not null,                                        -- ou personne extérieure
  autorise_par_nom text,
  cree_par uuid references public.membres (id) on delete set null,
  cree_par_nom text not null,
  cree_le timestamptz not null default now(),
  recu_confirme_le timestamptz,          -- le bénéficiaire confirme avoir reçu l'argent
  reliquat numeric(14, 0) not null default 0 check (reliquat >= 0),
  justifie_le timestamptz,               -- factures vérifiées par la trésorerie : bon clôturé
  justifie_par_nom text,
  annule_le timestamptz,
  annule_motif text,
  check (reliquat <= montant)
);
create index if not exists decaissements_date on public.decaissements (date_decaissement desc);
create index if not exists decaissements_beneficiaire on public.decaissements (beneficiaire_id);

create table if not exists public.pieces_decaissement (
  id uuid primary key default gen_random_uuid(),
  decaissement_id uuid not null references public.decaissements (id) on delete cascade,
  chemin text not null,
  nom text,
  ajoute_par_nom text,
  ajoute_le timestamptz not null default now()
);
create index if not exists pieces_decaissement_bon on public.pieces_decaissement (decaissement_id);

-- Autres entrées : solde de départ, don extérieur…
create table if not exists public.entrees_caisse (
  id uuid primary key default gen_random_uuid(),
  date_entree date not null default current_date,
  montant numeric(14, 0) not null check (montant > 0),
  motif text not null,
  cree_par_nom text not null,
  cree_le timestamptz not null default now(),
  annule_le timestamptz
);

-- ---------- Droits sur les bons ----------
-- Voir un bon : finances, bénéficiaire, dirigeant / adjoint de la commission concernée
create or replace function public.peut_voir_bon(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from decaissements d
    where d.id = p_id and (
      public.a_droit('finances')
      or d.beneficiaire_id = public.mon_membre_id()
      or (d.commission_id is not null and d.commission_id = public.ma_commission_responsable())))
$$;
-- Ajouter une facture : trésorerie ou bénéficiaire, tant que le bon n'est pas clôturé
create or replace function public.peut_justifier_bon(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from decaissements d
    where d.id = p_id and d.justifie_le is null and d.annule_le is null
      and (public.a_droit('tresorerie') or d.beneficiaire_id = public.mon_membre_id()))
$$;

alter table public.decaissements enable row level security;
alter table public.pieces_decaissement enable row level security;
alter table public.entrees_caisse enable row level security;

drop policy if exists decaissements_lecture on public.decaissements;
create policy decaissements_lecture on public.decaissements for select to authenticated using (public.peut_voir_bon(id));
drop policy if exists pieces_lecture on public.pieces_decaissement;
create policy pieces_lecture on public.pieces_decaissement for select to authenticated using (public.peut_voir_bon(decaissement_id));
drop policy if exists entrees_lecture on public.entrees_caisse;
create policy entrees_lecture on public.entrees_caisse for select to authenticated using (public.a_droit('finances'));

grant select on public.decaissements, public.pieces_decaissement, public.entrees_caisse to authenticated;

-- Photos des factures (privées), rangées par bon : <id du bon>/<fichier>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('justificatifs', 'justificatifs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists justificatifs_depot on storage.objects;
create policy justificatifs_depot on storage.objects for insert to authenticated
  with check (bucket_id = 'justificatifs' and public.peut_justifier_bon(((storage.foldername(name))[1])::uuid));
drop policy if exists justificatifs_lecture on storage.objects;
create policy justificatifs_lecture on storage.objects for select to authenticated
  using (bucket_id = 'justificatifs' and public.peut_voir_bon(((storage.foldername(name))[1])::uuid));

-- ---------- Opérations ----------
create or replace function public.moi_actif() returns public.membres
language plpgsql stable security definer set search_path = public as $$
declare v membres;
begin
  select * into v from membres where user_id = auth.uid() and actif;
  if v.id is null then raise exception 'Session expirée. Reconnectez-vous.'; end if;
  return v;
end
$$;

-- Le trésorier remet de l'argent : crée le bon et renvoie son identifiant
create or replace function public.creer_decaissement(
  p_montant numeric, p_date date, p_motif text, p_beneficiaire uuid, p_beneficiaire_nom text,
  p_commission uuid default null, p_projet uuid default null, p_moyen text default null, p_autorise_par text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_moi membres := public.moi_actif();
  v_nom text;
  v_id uuid;
begin
  if not public.a_droit('tresorerie') then raise exception 'Action réservée à la trésorerie'; end if;
  if p_montant is null or p_montant <= 0 then raise exception 'Montant invalide'; end if;
  if coalesce(trim(p_motif), '') = '' then raise exception 'Indiquez le motif du décaissement'; end if;
  if p_beneficiaire is not null then
    select prenom || ' ' || nom into v_nom from membres where id = p_beneficiaire and actif;
    if v_nom is null then raise exception 'Bénéficiaire introuvable'; end if;
  else
    v_nom := nullif(trim(p_beneficiaire_nom), '');
    if v_nom is null then raise exception 'Indiquez qui reçoit l''argent'; end if;
  end if;
  insert into decaissements (numero, date_decaissement, montant, moyen, motif, commission_id, projet_id,
                             beneficiaire_id, beneficiaire_nom, autorise_par_nom, cree_par, cree_par_nom)
  values (public.prochain_numero('BD', coalesce(p_date, current_date)), coalesce(p_date, current_date), p_montant,
          nullif(trim(p_moyen), ''), trim(p_motif), p_commission, p_projet, p_beneficiaire, v_nom,
          nullif(trim(p_autorise_par), ''), v_moi.id, v_moi.prenom || ' ' || v_moi.nom)
  returning id into v_id;
  return v_id;
end
$$;

-- Le bénéficiaire confirme, depuis son compte, avoir reçu l'argent
create or replace function public.confirmer_reception(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_moi membres := public.moi_actif();
begin
  update decaissements set recu_confirme_le = now()
  where id = p_id and beneficiaire_id = v_moi.id and recu_confirme_le is null and annule_le is null;
  if not found then raise exception 'Ce bon ne vous est pas destiné, ou il est déjà confirmé.'; end if;
end
$$;

create or replace function public.ajouter_piece(p_id uuid, p_chemin text, p_nom text) returns void
language plpgsql security definer set search_path = public as $$
declare v_moi membres := public.moi_actif();
begin
  if not public.peut_justifier_bon(p_id) then raise exception 'Vous ne pouvez pas ajouter de facture à ce bon.'; end if;
  if split_part(p_chemin, '/', 1) <> p_id::text then raise exception 'Fichier invalide'; end if;
  insert into pieces_decaissement (decaissement_id, chemin, nom, ajoute_par_nom)
  values (p_id, p_chemin, nullif(trim(p_nom), ''), v_moi.prenom || ' ' || v_moi.nom);
end
$$;

-- La trésorerie clôture le bon : factures vérifiées, reliquat éventuellement rendu
create or replace function public.cloturer_decaissement(p_id uuid, p_reliquat numeric default 0) returns void
language plpgsql security definer set search_path = public as $$
declare v_moi membres := public.moi_actif();
begin
  if not public.a_droit('tresorerie') then raise exception 'Action réservée à la trésorerie'; end if;
  update decaissements set reliquat = coalesce(p_reliquat, 0), justifie_le = now(), justifie_par_nom = v_moi.prenom || ' ' || v_moi.nom
  where id = p_id and annule_le is null and justifie_le is null;
  if not found then raise exception 'Bon introuvable, annulé ou déjà clôturé.'; end if;
end
$$;

create or replace function public.rouvrir_decaissement(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.moi_actif();
  if not public.a_droit('tresorerie') then raise exception 'Action réservée à la trésorerie'; end if;
  update decaissements set justifie_le = null, justifie_par_nom = null, reliquat = 0 where id = p_id and annule_le is null;
end
$$;

-- Annuler plutôt que supprimer : le numéro reste, le bon apparaît « Annulé »
create or replace function public.annuler_decaissement(p_id uuid, p_motif text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.moi_actif();
  if not public.a_droit('tresorerie') then raise exception 'Action réservée à la trésorerie'; end if;
  if coalesce(trim(p_motif), '') = '' then raise exception 'Indiquez le motif de l''annulation'; end if;
  update decaissements set annule_le = now(), annule_motif = trim(p_motif) where id = p_id and annule_le is null;
  if not found then raise exception 'Bon introuvable ou déjà annulé.'; end if;
end
$$;

create or replace function public.ajouter_entree(p_montant numeric, p_date date, p_motif text) returns void
language plpgsql security definer set search_path = public as $$
declare v_moi membres := public.moi_actif();
begin
  if not public.a_droit('tresorerie') then raise exception 'Action réservée à la trésorerie'; end if;
  if p_montant is null or p_montant <= 0 then raise exception 'Montant invalide'; end if;
  if coalesce(trim(p_motif), '') = '' then raise exception 'Indiquez le motif'; end if;
  insert into entrees_caisse (date_entree, montant, motif, cree_par_nom)
  values (coalesce(p_date, current_date), p_montant, trim(p_motif), v_moi.prenom || ' ' || v_moi.nom);
end
$$;

create or replace function public.annuler_entree(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.moi_actif();
  if not public.a_droit('tresorerie') then raise exception 'Action réservée à la trésorerie'; end if;
  update entrees_caisse set annule_le = now() where id = p_id and annule_le is null;
end
$$;

-- ---------- Reçus attribués à la confirmation ----------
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
    confirme_le = case when p_statut = 'en_attente' then null else now() end,
    numero_recu = case when p_statut = 'confirme' and numero_recu is null then public.prochain_numero('RC') else numero_recu end,
    code_verif = coalesce(code_verif, public.code_verification())
  where id = p_id;
  if not found then raise exception 'Cotisation introuvable'; end if;
end
$$;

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
                           statut, confirme_par, confirme_par_nom, confirme_le, numero_recu, code_verif)
  values (p_membre, p_montant, coalesce(p_date, current_date), p_type, p_projet,
          nullif(trim(p_moyen), ''), nullif(trim(p_reference), ''), nullif(trim(p_note), ''),
          'confirme', v_moi.id, v_moi.prenom || ' ' || v_moi.nom, now(), public.prochain_numero('RC'), public.code_verification());
end
$$;

-- ---------- Caisse : solde et journal ----------
create or replace function public.solde_caisse()
returns table (total_cotisations numeric, total_autres numeric, total_decaisse numeric, total_reliquats numeric, solde numeric,
               bons_a_justifier int, montant_a_justifier numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.a_droit('finances') then raise exception 'Action réservée aux responsables des finances'; end if;
  return query
  with c as (select coalesce(sum(x.montant), 0) as t from cotisations x where x.statut = 'confirme'),
       e as (select coalesce(sum(x.montant), 0) as t from entrees_caisse x where x.annule_le is null),
       d as (select coalesce(sum(x.montant), 0) as t, coalesce(sum(x.reliquat), 0) as r,
                    count(*) filter (where x.justifie_le is null)::int as n,
                    coalesce(sum(x.montant) filter (where x.justifie_le is null), 0) as m
             from decaissements x where x.annule_le is null)
  select c.t, e.t, d.t, d.r, c.t + e.t - d.t + d.r, d.n, d.m from c, e, d;
end
$$;

-- Journal : nature = cotisations (regroupées par jour de paiement), entree, decaissement ou reliquat
create or replace function public.journal_caisse(p_limite int default 100, p_depuis int default 0)
returns table (jour date, nature text, montant numeric, libelle text, reference_id uuid, quand timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.a_droit('finances') then raise exception 'Action réservée aux responsables des finances'; end if;
  return query
  select * from (
    select c.date_paiement, 'cotisations'::text, sum(c.montant),
           'Cotisations et dons (' || count(*) || ' paiement' || case when count(*) > 1 then 's' else '' end || ')',
           null::uuid, max(c.confirme_le)
    from cotisations c where c.statut = 'confirme' group by c.date_paiement
    union all
    select e.date_entree, 'entree', e.montant, e.motif, e.id, e.cree_le from entrees_caisse e where e.annule_le is null
    union all
    select d.date_decaissement, 'decaissement', d.montant, d.numero || ' · ' || d.motif || ' · ' || d.beneficiaire_nom, d.id, d.cree_le
    from decaissements d where d.annule_le is null
    union all
    select d.justifie_le::date, 'reliquat', d.reliquat, 'Reliquat rendu · ' || d.numero, d.id, d.justifie_le
    from decaissements d where d.annule_le is null and d.reliquat > 0
  ) j
  order by 1 desc, 6 desc nulls last
  limit p_limite offset p_depuis;
end
$$;

-- Vérification d'un document imprimé (code QR) : tout membre connecté qui possède le code
create or replace function public.verifier_document(p_numero text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.est_membre() then raise exception 'Connectez-vous pour vérifier un document.'; end if;
  if p_numero like 'BD-%' then
    select jsonb_build_object('type', 'bon', 'numero', numero, 'date', date_decaissement, 'montant', montant,
             'personne', beneficiaire_nom, 'objet', motif,
             'statut', case when annule_le is not null then 'annule' when justifie_le is not null then 'justifie'
                            when beneficiaire_id is not null and recu_confirme_le is null then 'a_confirmer' else 'a_justifier' end)
      into r from decaissements where numero = p_numero and code_verif = p_code;
  else
    select jsonb_build_object('type', 'recu', 'numero', c.numero_recu, 'date', c.date_paiement, 'montant', c.montant,
             'personne', m.prenom || ' ' || m.nom,
             'objet', coalesce(t.nom, p.nom, 'Cotisation générale'),
             'statut', c.statut::text)
      into r
      from cotisations c join membres m on m.id = c.membre_id
      left join types_cotisation t on t.id = c.type_id left join projets p on p.id = c.projet_id
      where c.numero_recu = p_numero and c.code_verif = p_code;
  end if;
  return r;
end
$$;

-- ---------- Projets : les dépenses incluent les décaissements liés ----------
drop view if exists public.projets_bilan;
create view public.projets_bilan as
  select p.id, p.nom, p.description, p.responsable, p.statut, p.objectif,
         (p.montant_depense + coalesce(d.net, 0))::numeric(14, 0) as montant_depense,
         p.montant_depense as depense_saisie,                       -- part saisie à la main dans la fiche du projet
         p.date_debut, p.date_fin, p.a_la_une, p.created_at,
         coalesce(c.total, 0)::numeric(14, 0) as montant_collecte
  from public.projets p
  left join lateral (select sum(montant) as total from public.cotisations where projet_id = p.id and statut = 'confirme') c on true
  left join lateral (select sum(montant - reliquat) as net from public.decaissements where projet_id = p.id and annule_le is null) d on true
  where public.est_membre();
revoke all on public.projets_bilan from anon, public;
grant select on public.projets_bilan to authenticated;

-- ---------- Accès aux fonctions ----------
do $$
declare f text;
begin
  foreach f in array array[
    'creer_decaissement(numeric, date, text, uuid, text, uuid, uuid, text, text)',
    'confirmer_reception(uuid)', 'ajouter_piece(uuid, text, text)', 'cloturer_decaissement(uuid, numeric)',
    'rouvrir_decaissement(uuid)', 'annuler_decaissement(uuid, text)', 'ajouter_entree(numeric, date, text)',
    'annuler_entree(uuid)', 'solde_caisse()', 'journal_caisse(int, int)', 'verifier_document(text, text)',
    'peut_voir_bon(uuid)', 'peut_justifier_bon(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke execute on function public.prochain_numero(text, date) from public, anon, authenticated;
  revoke execute on function public.moi_actif() from public, anon;
  grant execute on function public.moi_actif() to authenticated;
end $$;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
