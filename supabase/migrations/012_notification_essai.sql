-- =============================================================================
-- Sama Dahira : notification d'essai (à exécuter après 011_annonces_images.sql)
--
--   Dans Plus › Notifications, le bouton « Envoyer une notification d'essai » demande au serveur
--   d'envoyer une notification aux téléphones du membre, puis affiche le compte rendu
--   (envoyée, échec et sa raison). Sert à vérifier toute la chaîne.
-- Le script peut être relancé sans risque.
-- =============================================================================

create or replace function public.notification_essai() returns bigint
language plpgsql security definer set search_path = public as $$
declare v uuid := public.mon_membre_id(); k bigint;
begin
  if v is null then raise exception 'Session expirée. Reconnectez-vous.'; end if;
  if not exists (select 1 from abonnements_push where membre_id = v) then
    raise exception 'Aucun téléphone enregistré pour vous : activez d''abord les notifications.';
  end if;
  if exists (select 1 from notifications where type = 'essai' and membre_id = v and cree_le > now() - interval '20 seconds') then
    raise exception 'Un essai est déjà en cours : patientez quelques secondes.';
  end if;
  insert into notifications (type, membre_id) values ('essai', v) returning id into k;
  return k;
end
$$;

-- Compte rendu de l'envoi (null tant que le serveur n'a pas traité l'essai)
create or replace function public.resultat_essai(p_id bigint) returns text
language sql stable security definer set search_path = public as $$
  select resultat from notifications where id = p_id and type = 'essai' and membre_id = public.mon_membre_id()
$$;

revoke all on function public.notification_essai() from public, anon;
revoke all on function public.resultat_essai(bigint) from public, anon;
grant execute on function public.notification_essai() to authenticated;
grant execute on function public.resultat_essai(bigint) to authenticated;
