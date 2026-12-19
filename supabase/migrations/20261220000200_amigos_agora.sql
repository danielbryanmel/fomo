-- 1.1 Ao vivo · "Amigos lá agora": presença verdadeira e temporal, sem localização exata.
-- Regra única de presença (private.venue_presence), usada pela ficha do lugar:
--   * conta só o check-in MAIS RECENTE de cada pessoa (quem fez check-in em outro lugar depois saiu deste);
--   * vale por 3 h a partir do check-in, ou até a pessoa tocar "Saí" (check_ins.left_at);
--   * a noite precisa estar no horário (mesma janela em que o check-in é aceito);
--   * conta e perfil de demonstração ficam fora.
-- Quem aparece com nome: só amigos mútuos, sem bloqueio, com check-in visível (não anônimo; modo discreto já força anônimo),
-- e depois do "mostrar só depois" (reveal_at). Os demais entram só como contagem, e só a partir de 3 pessoas.

alter table public.check_ins add column if not exists left_at timestamptz;

create or replace function private.venue_presence(p_venue uuid)
returns table (user_id uuid, visibility text, since timestamptz, reveal_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select x.user_id, x.visibility, x.created_at, x.reveal_at
  from (
    select distinct on (c.user_id) c.user_id, c.visibility, c.created_at, c.reveal_at, c.left_at, e.venue_id,
      e.starts_at, e.ends_at
    from public.check_ins c
    join public.events e on e.id = c.event_id
    join public.profiles p on p.id = c.user_id
    where c.created_at > now() - interval '3 hours'
      and not e.is_demo and not p.is_demo
    order by c.user_id, c.created_at desc
  ) x
  where x.venue_id = p_venue
    and x.left_at is null
    and now() >= x.starts_at - interval '3 hours'
    and now() <= coalesce(x.ends_at, x.starts_at + interval '10 hours') + interval '2 hours';
$$;
revoke execute on function private.venue_presence(uuid) from public, anon, authenticated;

-- Quem dos meus amigos está no lugar agora. Nunca devolve coordenada nem quem é anônimo.
create or replace function public.venue_friends_now(p_venue uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  friends jsonb;
  shown int;
  total int;
  mine record;
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.venues where id = p_venue and is_active) then
    return null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'displayName', p.display_name,
      'avatarUrl', p.avatar_url, 'sinceMin', greatest(0, floor(extract(epoch from now() - vp.since) / 60))::int)
      order by vp.since desc), '[]'::jsonb), count(*)::int
    into friends, shown
  from private.venue_presence(p_venue) vp
  join public.profiles p on p.id = vp.user_id
  where vp.user_id <> uid
    and vp.visibility in ('friends', 'followers', 'public')
    and not p.discreet_mode
    and (vp.reveal_at is null or vp.reveal_at <= now())
    and private.follow_status(uid, vp.user_id) = 'accepted'
    and private.follow_status(vp.user_id, uid) = 'accepted'
    and not private.is_blocked(uid, vp.user_id);
  select count(*)::int into total from private.venue_presence(p_venue) vp
  where vp.user_id <> uid and not private.is_blocked(uid, vp.user_id);
  select vp.since, vp.visibility into mine from private.venue_presence(p_venue) vp where vp.user_id = uid;
  return jsonb_build_object(
    'venueId', p_venue,
    'serverTime', now(),
    'ttlMin', 180,
    'friends', friends,
    -- demais pessoas com check-in (inclui anônimos): só a partir de 3, para ninguém ser identificado por exclusão
    'othersCount', case when total - shown >= 3 then total - shown end,
    'me', case when mine.since is null then null
      else jsonb_build_object('sinceMin', greatest(0, floor(extract(epoch from now() - mine.since) / 60))::int,
        'visibility', mine.visibility) end
  );
end $$;
revoke execute on function public.venue_friends_now(uuid) from public, anon;
grant execute on function public.venue_friends_now(uuid) to authenticated;

-- "Saí daqui": encerra a própria presença no lugar na hora (não apaga o check-in, que segue no histórico).
create or replace function public.leave_venue(p_venue uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.check_ins c set left_at = now()
  from public.events e
  where e.id = c.event_id and e.venue_id = p_venue and c.user_id = uid and c.left_at is null
    and c.created_at > now() - interval '3 hours';
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.leave_venue(uuid) from public, anon;
grant execute on function public.leave_venue(uuid) to authenticated;

-- Um novo check-in no mesmo rolê (editar visibilidade) volta a valer como presença.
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
  do update set visibility = excluded.visibility, reveal_at = excluded.reveal_at, left_at = null;
  return public.event_presence(p_event_id);
end $$;
revoke execute on function private.check_in__impl(uuid, text, integer) from public, anon, authenticated;

-- A contagem da ficha ("N pessoas com check-in agora") passa a usar a mesma regra de presença.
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
    'checkinsNow', (select case when count(*) >= 3 then count(*) end from private.venue_presence(p_venue))
  ) end;
$$;
revoke execute on function public.venue_live(uuid) from public, anon;
grant execute on function public.venue_live(uuid) to authenticated;
