-- =============================================================================
-- Sama Dahira : tâches programmées des notifications (à exécuter une fois, après 008_notifications.sql
-- et après avoir déployé la fonction « notifier »).
--
-- Remplacez VOTRE-PROJET par l'identifiant de votre projet Supabase
-- (l'adresse https://VOTRE-PROJET.supabase.co, dans Project Settings > API).
--
--   - chaque minute : appelle « notifier » s'il y a des notifications en attente ;
--   - chaque heure : appelle « notifier » pour préparer les rappels du jour.
-- Le script peut être relancé : il remplace les tâches existantes.
-- =============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobname) from cron.job where jobname in ('notifier-file', 'notifier-rappels');

select cron.schedule('notifier-file', '* * * * *', $$
  select net.http_post(url := 'https://VOTRE-PROJET.supabase.co/functions/v1/notifier', body := '{}'::jsonb, timeout_milliseconds := 60000)
  where exists (select 1 from public.notifications where pris_le is null)
$$);

select cron.schedule('notifier-rappels', '2 * * * *', $$
  select net.http_post(url := 'https://VOTRE-PROJET.supabase.co/functions/v1/notifier', body := '{}'::jsonb, timeout_milliseconds := 60000)
$$);

-- Pour vérifier : select jobname, schedule, active from cron.job;
-- Derniers envois : select type, cree_le, pris_le, resultat from public.notifications order by id desc limit 20;
