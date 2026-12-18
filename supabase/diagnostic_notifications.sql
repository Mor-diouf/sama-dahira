-- =============================================================================
-- Sama Dahira : diagnostic des notifications (lecture seule, ne modifie rien)
-- À coller dans Supabase › SQL Editor. Une seule liste, à lire de haut en bas :
--   file    : les dernières notifications et leur résultat (« EN ATTENTE » = jamais envoyée)
--   cron    : les tâches programmées (il en faut deux, actives)
--   passage : les derniers passages de ces tâches
--   appel   : les dernières réponses de la fonction notifier à ces tâches
-- =============================================================================
(select 'file' as quoi, n.cree_le as quand,
        n.type || ' → ' || coalesce(n.resultat, case when n.pris_le is null then 'EN ATTENTE (jamais prise)' else 'prise, sans résultat' end) as detail
   from public.notifications n order by n.id desc limit 8)
union all
(select 'cron', null, j.jobname || ' : ' || j.schedule || case when j.active then ' (active)' else ' (INACTIVE)' end
   from cron.job j)
union all
(select 'passage', d.start_time, j.jobname || ' : ' || d.status || coalesce(' — ' || left(d.return_message, 150), '')
   from cron.job_run_details d join cron.job j on j.jobid = d.jobid order by d.start_time desc limit 5)
union all
(select 'appel', r.created,
        coalesce(r.status_code::text, 'pas de réponse') || coalesce(' — ' || left(r.error_msg, 150), '') || coalesce(' — ' || left(r.content, 150), '')
   from net._http_response r order by r.id desc limit 5);
