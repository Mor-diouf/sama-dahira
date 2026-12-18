-- =============================================================================
-- Sama Dahira : documents et archives lus dans l'application (à exécuter après 008_notifications.sql)
--
--   - un document peut être un fichier envoyé dans l'application (PDF ou image) au lieu d'un lien ;
--   - une archive peut avoir ses photos et ses comptes rendus (PDF) dans l'application ;
--   - ces fichiers sont rangés dans un espace PRIVÉ « documents » : seuls les membres connectés
--     peuvent les lire, seuls les postes ayant le droit « Publication » peuvent en ajouter ou en retirer.
-- Le script peut être relancé sans risque.
-- =============================================================================

-- ---------- Documents : fichier ou lien ----------
alter table public.documents alter column lien drop not null;
alter table public.documents add column if not exists chemin text;         -- fichier dans l'espace « documents »
alter table public.documents add column if not exists type_fichier text;   -- application/pdf, image/jpeg…
alter table public.documents add column if not exists taille int;          -- en octets
do $$ begin
  alter table public.documents add constraint documents_lien_ou_fichier check (lien is not null or chemin is not null);
exception when duplicate_object then null; end $$;

-- ---------- Archives : photos et comptes rendus ----------
create table if not exists public.archives_fichiers (
  id uuid primary key default gen_random_uuid(),
  archive_id uuid not null references public.archives (id) on delete cascade,
  chemin text not null,
  nom text,
  type_fichier text not null,
  taille int,
  ordre int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists archives_fichiers_archive on public.archives_fichiers (archive_id, ordre);
alter table public.archives_fichiers enable row level security;
grant select, insert, update, delete on public.archives_fichiers to authenticated;
grant all on public.archives_fichiers to service_role;
drop policy if exists archives_fichiers_lecture on public.archives_fichiers;
drop policy if exists archives_fichiers_ecriture on public.archives_fichiers;
create policy archives_fichiers_lecture on public.archives_fichiers for select to authenticated using (public.est_membre());
create policy archives_fichiers_ecriture on public.archives_fichiers for all to authenticated
  using (public.a_droit('publication')) with check (public.a_droit('publication'));

-- ---------- Espace de stockage privé ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists documents_fichiers_lecture on storage.objects;
drop policy if exists documents_fichiers_depot on storage.objects;
drop policy if exists documents_fichiers_modification on storage.objects;
drop policy if exists documents_fichiers_retrait on storage.objects;
create policy documents_fichiers_lecture on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.est_membre());
create policy documents_fichiers_depot on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.a_droit('publication'));
create policy documents_fichiers_modification on storage.objects for update to authenticated
  using (bucket_id = 'documents' and public.a_droit('publication'));
create policy documents_fichiers_retrait on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.a_droit('publication'));

-- ---------- Documents et archives : même droit que le reste de la publication ----------
drop policy if exists documents_ecriture on public.documents;
create policy documents_ecriture on public.documents for all to authenticated
  using (public.a_droit('publication')) with check (public.a_droit('publication'));
drop policy if exists archives_ecriture on public.archives;
create policy archives_ecriture on public.archives for all to authenticated
  using (public.a_droit('publication')) with check (public.a_droit('publication'));
