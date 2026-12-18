-- =============================================================================
-- Sama Dahira : affiches des événements (à exécuter après 005_lieux_paiement.sql)
--
--   - chaque événement peut avoir une affiche (image) ;
--   - les affiches sont rangées dans un espace de stockage public : une affiche est faite
--     pour être vue et partagée (WhatsApp…), et son adresse contient un nom imprévisible ;
--   - seuls les postes ayant le droit « Publication » peuvent en ajouter, remplacer ou retirer.
-- Le script peut être relancé sans risque.
-- =============================================================================

-- Chemin de l'image dans l'espace « affiches » (ex. evenements/1734520000000-ab12cd.jpg)
alter table public.evenements add column if not exists affiche text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('affiches', 'affiches', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists affiches_lecture on storage.objects;
drop policy if exists affiches_depot on storage.objects;
drop policy if exists affiches_modification on storage.objects;
drop policy if exists affiches_retrait on storage.objects;
-- La lecture par l'adresse publique ne passe pas par ces règles ; celle-ci sert au retrait d'une affiche
create policy affiches_lecture on storage.objects for select to authenticated
  using (bucket_id = 'affiches' and public.est_membre());
create policy affiches_depot on storage.objects for insert to authenticated
  with check (bucket_id = 'affiches' and public.a_droit('publication'));
create policy affiches_modification on storage.objects for update to authenticated
  using (bucket_id = 'affiches' and public.a_droit('publication'));
create policy affiches_retrait on storage.objects for delete to authenticated
  using (bucket_id = 'affiches' and public.a_droit('publication'));
