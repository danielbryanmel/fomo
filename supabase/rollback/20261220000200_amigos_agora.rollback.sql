-- Rollback de 20261220000200_amigos_agora.sql: volta venue_live e check_in__impl às versões anteriores,
-- remove as funções novas e a coluna left_at (quem tocou "Saí" perde só essa marca; o check-in continua).
drop function if exists public.venue_friends_now(uuid);
drop function if exists public.leave_venue(uuid);
create or replace function private.check_in__impl(p_event_id uuid, p_visibility text, p_reveal_minutes integer default 0)
returns jsonb language plpgsql security definer set search_path to 'public', 'private' as $$
declare uid uuid := auth.uid(); e events; vis text := p_visibility;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from profiles where id = uid) then raise exception 'profile_required' using errcode = '42501'; end if;
  if p_visibility not in ('public', 'friends', 'followers', 'private') then raise exception 'invalid_visibility' using errcode = '22023'; end if;
  if coalesce(p_reveal_minutes, 0) not between 0 and 1440 then raise exception 'invalid_reveal' using errcode = '22023'; end if;
  if (select discreet_mode from profiles where id = uid) then vis := 'private'; end if;
  select * into e from events where id = p_event_id and status in ('approved', 'ended');
  if not found then raise exception 'event_not_available' using errcode = '22023'; end if;
  if now() < e.starts_at - interval '3 hours'
     or now() > coalesce(e.ends_at, e.starts_at + interval '10 hours') + interval '2 hours' then
    raise exception 'checkin_closed' using errcode = '22023';
  end if;
  -- limite só para check-ins NOVOS (editar o próprio check-in não conta)
  if not exists (select 1 from check_ins where user_id = uid and event_id = p_event_id)
     and (select count(*) from check_ins where user_id = uid and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into check_ins (user_id, event_id, status, visibility, reveal_at)
  values (uid, p_event_id, 'declared', vis,
          case when coalesce(p_reveal_minutes, 0) > 0 and vis <> 'private' then now() + make_interval(mins => p_reveal_minutes) end)
  on conflict (user_id, event_id) where event_id is not null
  do update set visibility = excluded.visibility, reveal_at = excluded.reveal_at;
  return public.event_presence(p_event_id);
end $$;
revoke execute on function private.check_in__impl(uuid, text, integer) from public, anon, authenticated;

create or replace function public.venue_live(p_venue uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with v as (select id from public.venues where id = p_venue and is_active),
  nights as (
    select e.id from public.events e, v
    where e.venue_id = v.id and e.status = 'approved' and not e.is_demo
      and e.starts_at <= now() and coalesce(e.ends_at, e.starts_at + interval '8 hours') > now() - interval '3 hours'
  ),
  tonight as (
    -- linha do tempo da noite (12 h): só horas com relato, um voto por pessoa por hora; nada inventado
    select date_trunc('hour', r.created_at at time zone 'America/Sao_Paulo') as h,
      round(avg(r.crowd))::int as crowd, count(*) as people
    from (
      select distinct on (coalesce(r.user_id::text, r.id::text), date_trunc('hour', r.created_at)) r.*
      from public.live_reports r
      join public.events e on e.id = r.event_id
      left join public.profiles p on p.id = r.user_id, v
      where e.venue_id = v.id and not e.is_demo and not coalesce(p.is_demo, false)
        and r.created_at >= now() - interval '12 hours'
      order by coalesce(r.user_id::text, r.id::text), date_trunc('hour', r.created_at), r.created_at desc
    ) r
    group by 1
  )
  select case when not exists (select 1 from v) then null else jsonb_build_object(
    'venueId', p_venue,
    'serverTime', now(),
    'ttlMin', (select report_ttl_min from public.live_config limit 1),
    'freshMin', 30,
    'live', private.live_summary(coalesce((select array_agg(id) from nights), '{}'), true) - 'ttlMin',
    'timeline', coalesce((select jsonb_agg(jsonb_build_object('hour', to_char(h, 'HH24') || 'h', 'crowd', crowd, 'people', people) order by h) from tonight), '[]'::jsonb),
    'checkinsNow', (select case when count(distinct c.user_id) >= 3 then count(distinct c.user_id) end
      from public.check_ins c
      join public.events e on e.id = c.event_id
      join public.profiles p on p.id = c.user_id, v
      where e.venue_id = v.id and not e.is_demo and not p.is_demo and e.status = 'approved'
        and e.starts_at <= now() and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now()
        and c.created_at >= now() - interval '6 hours' and c.visibility <> 'private')
  ) end;
$$;
revoke execute on function public.venue_live(uuid) from public, anon;
grant execute on function public.venue_live(uuid) to authenticated;
drop function if exists private.venue_presence(uuid);
alter table public.check_ins drop column if exists left_at;
