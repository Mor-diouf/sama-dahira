-- =============================================================================
-- Sama Dahira : affiches des projets (à exécuter après 006_affiches.sql)
--
--   - chaque projet peut avoir une affiche (image), rangée dans le même espace « affiches »
--     que celles des événements (dossier projets/) : les règles de 006 s'appliquent déjà ;
--   - la vue projets_bilan, lue par l'application, transmet cette affiche.
-- Le script peut être relancé sans risque.
-- =============================================================================

alter table public.projets add column if not exists affiche text;

-- Même vue qu'en 004, avec l'affiche ajoutée en dernière colonne
create or replace view public.projets_bilan as
  select p.id, p.nom, p.description, p.responsable, p.statut, p.objectif,
         (p.montant_depense + coalesce(d.net, 0))::numeric(14, 0) as montant_depense,
         p.montant_depense as depense_saisie,                       -- part saisie à la main dans la fiche du projet
         p.date_debut, p.date_fin, p.a_la_une, p.created_at,
         coalesce(c.total, 0)::numeric(14, 0) as montant_collecte,
         p.affiche
  from public.projets p
  left join lateral (select sum(montant) as total from public.cotisations where projet_id = p.id and statut = 'confirme') c on true
  left join lateral (select sum(montant - reliquat) as net from public.decaissements where projet_id = p.id and annule_le is null) d on true
  where public.est_membre();
revoke all on public.projets_bilan from anon, public;
grant select on public.projets_bilan to authenticated;
