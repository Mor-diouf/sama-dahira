-- =============================================================================
-- Sama Dahira : lieux du Dahira et liens de paiement (à exécuter après 004_caisse.sql)
--
--   - lieux : le siège et les autres lieux de rencontre, avec leur position exacte
--     (latitude, longitude) pour guider les membres jusqu'à eux ;
--   - un événement peut être rattaché à un de ces lieux ;
--   - un numéro de paiement peut porter un lien de paiement (Wave Business, etc.).
-- Le script peut être relancé sans risque.
-- =============================================================================

-- ---------- Lieux ----------
create table if not exists public.lieux (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  adresse text,
  -- Repères pour trouver l'entrée : « derrière la pharmacie, portail vert »
  indications text,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  -- Le siège : affiché sur l'accueil et proposé par défaut pour les événements
  principal boolean not null default false,
  ordre int not null default 0,
  created_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null))
);
-- Un seul siège
create unique index if not exists lieux_un_seul_principal on public.lieux (principal) where principal;

alter table public.lieux enable row level security;
grant select, insert, update, delete on public.lieux to authenticated;
grant all on public.lieux to service_role;

drop policy if exists lieux_lecture on public.lieux;
drop policy if exists lieux_ecriture on public.lieux;
create policy lieux_lecture on public.lieux for select to authenticated using (public.est_membre());
create policy lieux_ecriture on public.lieux for all to authenticated
  using (public.a_droit('publication') or public.a_droit('parametres'))
  with check (public.a_droit('publication') or public.a_droit('parametres'));

-- ---------- Événements : lieu enregistré ----------
alter table public.evenements add column if not exists lieu_id uuid references public.lieux (id) on delete set null;

-- ---------- Numéros de paiement : lien de paiement ----------
alter table public.infos_cotisation add column if not exists lien_paiement text;
do $$ begin
  alter table public.infos_cotisation add constraint infos_lien_https check (lien_paiement is null or lien_paiement ~ '^https://');
exception when duplicate_object then null; end $$;
