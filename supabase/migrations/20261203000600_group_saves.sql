-- Aceitou o convite do grupo: o rolê entra em "Quero ir" (com lembrete antes). Recusou: sai.
create or replace function public.respond_group(p_group uuid, p_status text)
returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := auth.uid(); g groups;
begin
  if p_status not in ('going', 'maybe', 'declined') then raise exception 'invalid_status' using errcode = '22023'; end if;
  update group_members set status = p_status, responded_at = now() where group_id = p_group and user_id = uid;
  if not found then raise exception 'not_invited' using errcode = '42501'; end if;
  select * into g from groups where id = p_group;
  if p_status = 'going' and g.event_id is not null then
    insert into saved_events (user_id, event_id) values (uid, g.event_id) on conflict do nothing;
  elsif p_status = 'declined' and g.event_id is not null then
    delete from saved_events where user_id = uid and event_id = g.event_id;
  end if;
  if g.owner_id <> uid then
    insert into notifications (user_id, type, actor_id, entity_type, entity_id) values (g.owner_id, 'group_response', uid, 'group', p_group);
  end if;
end $$;
