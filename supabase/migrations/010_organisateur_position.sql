-- =============================================================================
-- Sama Dahira : Dahira chez un membre, avec sa position exacte (à exécuter après 009_documents_fichiers.sql)
--
--   - un événement peut avoir un organisateur (le membre qui reçoit le Dahira cette semaine)
--     et sa propre position exacte (latitude, longitude) ;
--   - l'organisateur reçoit une notification lui demandant de partager la position ;
--     sur place, il touche « Je suis sur place » et son téléphone envoie la position ;
--   - tous les membres sont alors prévenus et ont un bouton « Itinéraire » (Google Maps).
-- Le script peut être relancé sans risque.
-- =============================================================================

alter table public.evenements add column if not exists organisateur_id uuid references public.membres (id) on delete set null;
alter table public.evenements add column if not exists organisateur_nom text;
alter table public.evenements add column if not exists latitude double precision check (latitude between -90 and 90);
alter table public.evenements add column if not exists longitude double precision check (longitude between -180 and 180);
alter table public.evenements add column if not exists position_le timestamptz;
create index if not exists evenements_organisateur on public.evenements (organisateur_id);

-- L'organisateur (ou un poste avec le droit « Publication ») partage la position exacte
create or replace function public.partager_position_evenement(p_id uuid, p_latitude double precision, p_longitude double precision)
returns void language plpgsql security definer set search_path = public as $$
declare e evenements;
begin
  select * into e from evenements where id = p_id;
  if e.id is null then raise exception 'Événement introuvable.'; end if;
  if not (e.organisateur_id = public.mon_membre_id() or public.a_droit('publication')) then
    raise exception 'Seul l''organisateur ou le bureau peut indiquer la position.';
  end if;
  if p_latitude is null or p_longitude is null or abs(p_latitude) > 90 or abs(p_longitude) > 180 then
    raise exception 'Position invalide.';
  end if;
  update evenements set latitude = p_latitude, longitude = p_longitude, position_le = now() where id = p_id;
end
$$;
revoke all on function public.partager_position_evenement(uuid, double precision, double precision) from public, anon;
grant execute on function public.partager_position_evenement(uuid, double precision, double precision) to authenticated;

-- Notifications : demande à l'organisateur, puis position annoncée à tous
create or replace function public.notifier_organisation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.debut < now() then return null; end if;
  if new.organisateur_id is not null and new.latitude is null
     and (tg_op = 'INSERT' or new.organisateur_id is distinct from old.organisateur_id) then
    insert into notifications (type, ref, membre_id) values ('organisateur', new.id, new.organisateur_id);
  end if;
  if tg_op = 'UPDATE' and new.latitude is not null and old.latitude is null then
    insert into notifications (type, ref) values ('position', new.id);
  end if;
  return null;
end
$$;
revoke all on function public.notifier_organisation() from public, anon, authenticated;

drop trigger if exists notifier_organisation on public.evenements;
create trigger notifier_organisation after insert or update of organisateur_id, latitude on public.evenements
  for each row execute function public.notifier_organisation();
