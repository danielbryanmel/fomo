-- Desfaz 20261217000100_venue_night_privacy: recria events.opened_by (com índice e FK), devolve aos rolês
-- os valores públicos de antes (opened_by, created_by, moderated_by), volta open_venue_night ao corpo
-- original e remove a tabela privada. ATENÇÃO: isso reexpõe quem abriu cada noite.
-- Noites abertas depois da migração voltam com opened_by preenchido e created_by/moderated_by nulos.
-- Testado no PGlite (scripts/rollback.test.mjs), antes e depois da terms_gate.
begin;
alter table public.events add column if not exists opened_by uuid references public.profiles (id) on delete set null;
create index if not exists events_opened_by_idx on public.events (opened_by, created_at) where opened_by is not null;

update public.events e
set opened_by = o.user_id, created_by = o.orig_created_by, moderated_by = o.orig_moderated_by
from private.venue_night_openers o
where o.event_id = e.id;

do $rb$
declare
  target text := case when to_regprocedure('private.open_venue_night__impl(uuid)') is not null
                      then 'private.open_venue_night__impl' else 'public.open_venue_night' end;
  body text := $body$
declare
  uid uuid := auth.uid();
  v venues;
  ev uuid;
  owner uuid;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from profiles where id = uid) then raise exception 'profile_required' using errcode = '42501'; end if;
  select * into v from venues where id = p_venue_id and is_active;
  if not found then raise exception 'venue_not_found' using errcode = '22023'; end if;

  -- já tem rolê aberto ou começando em até 3 h neste lugar (ligado a ele ou a até ~120 m)? usa esse
  select e.id into ev from events e
  where e.status = 'approved'
    and (e.venue_id = v.id or (abs(e.latitude - v.latitude) < 0.0011 and abs(e.longitude - v.longitude) < 0.0012))
    and e.starts_at <= now() + interval '3 hours'
    and coalesce(e.ends_at, e.starts_at + interval '10 hours') > now()
  order by (e.venue_id = v.id) desc, e.starts_at
  limit 1;
  if ev is not null then return ev; end if;

  if (select count(*) from events where opened_by = uid and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  select id into owner from profiles where is_moderator and not coalesce(is_demo, false) order by created_at limit 1;
  insert into events (title, description, category_id, status, starts_at, ends_at, venue_name, address,
                      latitude, longitude, venue_id, created_by, opened_by, moderated_by, moderated_at)
  values (left('Noite no ' || v.name, 120),
          'Rolê aberto no FOMO por quem está lá agora. Conte como está: lotação, fila e vibe.',
          v.category_id, 'approved', now() - interval '30 minutes', now() + interval '6 hours',
          v.name, v.address, v.latitude, v.longitude, v.id, coalesce(owner, uid), uid, owner, now())
  returning id into ev;
  return ev;
end $body$;
begin
  execute format('create or replace function %s(p_venue_id uuid) returns uuid language plpgsql security definer set search_path = public, private as %L',
                 target, body);
  if target like 'private.%' then
    execute format('revoke all on function %s(uuid) from public, anon, authenticated', target);
  else
    execute format('revoke execute on function %s(uuid) from public, anon', target);
    execute format('grant execute on function %s(uuid) to authenticated', target);
  end if;
end $rb$;

drop table private.venue_night_openers;
commit;
