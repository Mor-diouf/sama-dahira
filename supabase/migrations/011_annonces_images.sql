-- =============================================================================
-- Sama Dahira : image des annonces (à exécuter après 010_organisateur_position.sql)
--
--   - chaque annonce peut avoir une image, rangée dans l'espace public « affiches »
--     (dossier annonces/) : les règles de 006 s'appliquent déjà ;
--   - publier, modifier ou supprimer une annonce demande le droit « Publication »,
--     comme pour les événements, documents et archives.
-- Le script peut être relancé sans risque.
-- =============================================================================

alter table public.annonces add column if not exists image text;
alter table public.annonces add column if not exists modifie_le timestamptz;

drop policy if exists annonces_ecriture on public.annonces;
create policy annonces_ecriture on public.annonces for all to authenticated
  using (public.a_droit('publication')) with check (public.a_droit('publication'));
