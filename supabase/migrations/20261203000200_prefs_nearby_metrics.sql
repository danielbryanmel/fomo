-- Feedback do time (Kauê):
-- 1) Preferências no primeiro acesso (tipos de rolê + estilos de som) → notificações baseadas nelas.
-- 2) "Rolê perto de você": opcional, com localização APROXIMADA (arredondada a ~1 km), guardada só para isso.
-- 3) Métricas do beta por semana, para levar ao Excel (só moderação).

-- 1) ------------------------------------------------------------ preferências
-- tabela à parte (profiles é legível por outros usuários; isto não): só as funções abaixo leem e escrevem
create table if not exists public.user_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  pref_categories text[] not null default '{}',
  pref_styles text[] not null default '{}',
  prefs_set_at timestamptz,
  push_nearby boolean not null default false,
  near_lat double precision,
  near_lng double precision,
  near_at timestamptz
);
alter table public.user_prefs enable row level security;
revoke all on public.user_prefs from anon, authenticated;

-- estilos de som reconhecidos no título/descrição do rolê
create or replace function private.style_regex(p_style text)
returns text language sql immutable as $$
  select case p_style
    when 'funk' then 'funk|baile'
    when 'eletronica' then 'eletr[oô]n|techno|house|rave|psy|trance|drum ?(and|n|&) ?bass|dnb'
    when 'sertanejo' then 'sertanej|piseiro|forr[oó]|arrocha|modão'
    when 'pagode' then 'pagode|samba|roda de'
    when 'rap' then 'rap|trap|hip ?hop|r&b|rnb|black music'
    when 'rock' then 'rock|indie|punk|metal|emo|grunge'
    when 'pop' then 'pop|flashback|anos ?(80|90|2000)|divas|k-?pop'
    when 'mpb' then 'mpb|jazz|bossa|blues|soul|choro'
    else null end;
$$;

create or replace function private.matches_prefs(p_cats text[], p_styles text[], p_cat_slug text, p_text text)
returns boolean language sql immutable as $$
  select p_cat_slug = any(p_cats)
    or exists (select 1 from unnest(p_styles) s where p_text ~* private.style_regex(s));
$$;

create or replace function public.set_preferences(p_categories text[], p_styles text[])
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if exists (select 1 from unnest(coalesce(p_categories, '{}')) c where c not in (select slug from event_categories))
     or exists (select 1 from unnest(coalesce(p_styles, '{}')) s where private.style_regex(s) is null)
     or cardinality(coalesce(p_categories, '{}')) > 10 or cardinality(coalesce(p_styles, '{}')) > 10 then
    raise exception 'invalid_preferences' using errcode = '22023';
  end if;
  insert into user_prefs (user_id, pref_categories, pref_styles, prefs_set_at)
  values (uid, coalesce(p_categories, '{}'), coalesce(p_styles, '{}'), now())
  on conflict (user_id) do update set pref_categories = excluded.pref_categories, pref_styles = excluded.pref_styles, prefs_set_at = now();
end $$;

-- liga/desliga "rolê perto de você". Guarda só ~1 km de precisão (2 casas decimais).
create or replace function public.set_nearby(p_on boolean, p_lat double precision default null, p_lng double precision default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_on and (p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180) then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  insert into user_prefs (user_id) values (uid) on conflict (user_id) do nothing;
  if p_on then
    update user_prefs set push_nearby = true, near_lat = round(p_lat::numeric, 2), near_lng = round(p_lng::numeric, 2), near_at = now() where user_id = uid;
  else
    update user_prefs set push_nearby = false, near_lat = null, near_lng = null, near_at = null where user_id = uid;
  end if;
end $$;

create or replace function public.my_preferences()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('categories', pref_categories, 'styles', pref_styles, 'setAt', prefs_set_at,
    'nearby', push_nearby, 'nearbyAt', near_at)
  from user_prefs where user_id = (select auth.uid())), jsonb_build_object('categories', '{}'::text[], 'styles', '{}'::text[], 'setAt', null, 'nearby', false, 'nearbyAt', null));
$$;

revoke execute on function public.set_preferences(text[], text[]), public.set_nearby(boolean, double precision, double precision), public.my_preferences() from public, anon;
grant execute on function public.set_preferences(text[], text[]), public.set_nearby(boolean, double precision, double precision), public.my_preferences() to authenticated;
revoke execute on function private.style_regex(text), private.matches_prefs(text[], text[], text, text) from public, anon, authenticated;

-- km entre dois pontos (aproximação boa para distâncias de cidade)
create or replace function private.km(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable as $$
  select 111.32 * sqrt(power(b_lat - a_lat, 2) + power((b_lng - a_lng) * cos(radians((a_lat + b_lat) / 2)), 2));
$$;
revoke execute on function private.km(double precision, double precision, double precision, double precision) from public, anon, authenticated;

-- 2) ------------------------------------------------------------ cutucada com preferências
-- Ordem: (1) amigos no rolê → (2) rolê do seu gosto acontecendo (perto primeiro) → (3) grupo de hoje → (4) catálogo.
create or replace function public.enqueue_nudges()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_dow int := extract(isodow from (now() at time zone 'America/Sao_Paulo'));
  n int; r record; f record; g record; c record; m record; v_n int := 0;
begin
  select count(*) into n from events e
  where e.status = 'approved' and not coalesce(e.is_demo, false)
    and e.starts_at <= now() + interval '4 hours' and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now();
  if n = 0 then return 0; end if;
  for r in
    select p.id, p.pronoun, coalesce(up.pref_categories, '{}') pref_categories, coalesce(up.pref_styles, '{}') pref_styles,
      case when up.push_nearby then up.near_lat end near_lat, case when up.push_nearby then up.near_lng end near_lng
    from profiles p left join user_prefs up on up.user_id = p.id
    where p.push_nudges and not coalesce(p.is_demo, false)
      and exists (select 1 from push_subscriptions s where s.user_id = p.id)
      and not exists (select 1 from check_ins ci where ci.user_id = p.id and ci.created_at > now() - interval '8 hours')
      and not exists (select 1 from push_queue q where q.user_id = p.id and q.tag = 'nudge' and q.created_at > now() - interval '20 hours')
  loop
    -- (1) amigos com check-in visível nas últimas 3 h
    select min(pr.username) as fname, count(distinct ci.user_id)::int as k into f
    from follows fo join check_ins ci on ci.user_id = fo.followee_id join profiles pr on pr.id = ci.user_id
    where fo.follower_id = r.id and fo.status = 'accepted' and ci.visibility in ('public', 'followers')
      and ci.created_at > now() - interval '3 hours';
    if f.k > 0 then
      insert into push_queue (user_id, title, body, url, tag, image) values (r.id, 'Alerta de FOMO',
        '@' || f.fname || case when f.k > 1 then ' e mais ' || (f.k - 1) || case when f.k = 2 then ' amigo' else ' amigos' end else '' end
          || ' já ' || case when f.k > 1 then 'estão' else 'está' end || ' no rolê. E você?', '/', 'nudge', '/push/alerta.png');
      v_n := v_n + 1; continue;
    end if;
    -- (2) rolê do gosto da pessoa, acontecendo ou começando em até 2 h (o mais perto primeiro, se ela permitiu)
    if cardinality(r.pref_categories) + cardinality(r.pref_styles) > 0 then
      select e.id, e.title, e.venue_name,
        case when r.near_lat is not null then private.km(r.near_lat, r.near_lng, e.latitude, e.longitude) end as dist
      into m
      from events e join event_categories ec on ec.id = e.category_id
      where e.status = 'approved' and not coalesce(e.is_demo, false)
        and e.starts_at <= now() + interval '2 hours' and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now()
        and private.matches_prefs(r.pref_categories, r.pref_styles, ec.slug, e.title || ' ' || coalesce(e.description, ''))
      order by (r.near_lat is null), private.km(coalesce(r.near_lat, e.latitude), coalesce(r.near_lng, e.longitude), e.latitude, e.longitude), e.starts_at
      limit 1;
      if m.id is not null then
        insert into push_queue (user_id, title, body, url, tag, image) values (r.id,
          'Tem rolê do seu jeito hoje',
          left(m.title || coalesce(' · ' || m.venue_name, '') || case when m.dist is not null and m.dist < 15 then ' · a ' || replace(round(m.dist::numeric, 1)::text, '.', ',') || ' km' else '' end || '. Bora?', 240),
          '/event/' || m.id, 'nudge', '/push/bora.png');
        v_n := v_n + 1; continue;
      end if;
    end if;
    -- (3) grupo de um rolê de hoje em que a pessoa topou/talvez
    select gr.id, gr.name into g from group_members gm join groups gr on gr.id = gm.group_id join events e on e.id = gr.event_id
    where gm.user_id = r.id and gm.status in ('going', 'maybe')
      and e.starts_at between now() - interval '2 hours' and now() + interval '8 hours'
    order by e.starts_at limit 1;
    if g.id is not null and random() < 0.6 then
      insert into push_queue (user_id, title, body, url, tag, image) values (r.id,
        'Seu grupo tá esperando alguém tomar a iniciativa…', left('Que tal você? Chama a galera do "' || g.name || '".', 240),
        '/group/' || g.id, 'nudge', '/push/bora.png');
      v_n := v_n + 1; continue;
    end if;
    -- (4) catálogo: do dia ou de qualquer dia, do público certo, sem repetir os últimos 3
    select pc.* into c from push_copy pc
    where pc.active and (pc.dow is null or pc.dow = v_dow)
      and (pc.audience = 'all' or pc.audience = r.pronoun or (pc.audience = 'unset' and r.pronoun is null))
      and pc.id not in (select q.copy_id from push_queue q where q.user_id = r.id and q.copy_id is not null order by q.id desc limit 3)
    order by random() limit 1;
    if c.id is null then continue; end if;
    insert into push_queue (user_id, title, body, url, tag, image, copy_id)
    values (r.id, c.title, left(replace(c.body, '{n}', n::text), 240), '/', 'nudge', c.image, c.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function public.enqueue_nudges() from public, anon, authenticated;

-- "Rolê perto de você": a cada 30 min, das 18h às 2h. No máximo 1 por noite por pessoa, até 3 km.
create or replace function private.enqueue_nearby()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; m record; v_n int := 0;
begin
  for r in
    select p.id, up.near_lat, up.near_lng, up.pref_categories, up.pref_styles from profiles p join user_prefs up on up.user_id = p.id
    where up.push_nearby and up.near_lat is not null and up.near_at > now() - interval '14 days' and not coalesce(p.is_demo, false)
      and exists (select 1 from push_subscriptions s where s.user_id = p.id)
      and not exists (select 1 from check_ins ci where ci.user_id = p.id and ci.created_at > now() - interval '8 hours')
      and not exists (select 1 from push_queue q where q.user_id = p.id and q.tag = 'nearby' and q.created_at > now() - interval '16 hours')
      and not exists (select 1 from push_queue q where q.user_id = p.id and q.tag = 'nudge' and q.created_at > now() - interval '2 hours')
  loop
    select e.id, e.title, e.venue_name, private.km(r.near_lat, r.near_lng, e.latitude, e.longitude) as dist,
      (select count(*) from check_ins ci where ci.event_id = e.id and ci.created_at > now() - interval '3 hours') as people
    into m
    from events e join event_categories ec on ec.id = e.category_id
    where e.status = 'approved' and not coalesce(e.is_demo, false)
      and e.starts_at <= now() + interval '30 minutes' and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now() + interval '1 hour'
      and private.km(r.near_lat, r.near_lng, e.latitude, e.longitude) <= 3
    order by private.matches_prefs(r.pref_categories, r.pref_styles, ec.slug, e.title || ' ' || coalesce(e.description, '')) desc,
      private.km(r.near_lat, r.near_lng, e.latitude, e.longitude)
    limit 1;
    if m.id is null then continue; end if;
    insert into push_queue (user_id, title, body, url, tag, image) values (r.id, 'Rolê perto de você',
      left(m.title || coalesce(' · ' || m.venue_name, '') || ' · a ' || replace(round(m.dist::numeric, 1)::text, '.', ',') || ' km'
        || case when m.people >= 3 then ' · ' || m.people || ' pessoas já chegaram' else ', rolando agora' end || '.', 240),
      '/event/' || m.id, 'nearby', '/push/alerta.png');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function private.enqueue_nearby() from public, anon, authenticated;

-- 3) ------------------------------------------------------------ métricas do beta (Excel)
-- Uma linha por semana (segunda a domingo, horário de SP). Só moderação.
create or replace function public.beta_metrics(p_weeks int default 8)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_moderator() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    with weeks as (
      select (date_trunc('week', (now() at time zone 'America/Sao_Paulo')) - make_interval(weeks => g))::date as wk
      from generate_series(0, least(greatest(coalesce(p_weeks, 8), 1), 52) - 1) g
    ), w as (
      select wk, (wk::timestamp at time zone 'America/Sao_Paulo') a, ((wk + 7)::timestamp at time zone 'America/Sao_Paulo') b from weeks
    ), real_users as (select id, created_at, invited_by from profiles where not coalesce(is_demo, false)),
    activity as (
      select user_id, created_at from check_ins
      union all select author_id, created_at from posts
      union all select author_id, created_at from stories
      union all select user_id, created_at from live_reports
      union all select user_id, created_at from likes
      union all select author_id, created_at from comments
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'semana', to_char(w.wk, 'YYYY-MM-DD'),
      'contasNovas', (select count(*) from real_users u where u.created_at >= w.a and u.created_at < w.b),
      'contasTotal', (select count(*) from real_users u where u.created_at < w.b),
      'comNotificacao', (select count(distinct s.user_id) from push_subscriptions s join real_users u on u.id = s.user_id where s.created_at < w.b),
      'checkins', (select count(*) from check_ins c join real_users u on u.id = c.user_id where c.created_at >= w.a and c.created_at < w.b),
      'checkinsConfirmados', (select count(*) from check_ins c join real_users u on u.id = c.user_id where c.status = 'verified' and c.created_at >= w.a and c.created_at < w.b),
      'noitesComCheckin', (select count(distinct ((c.created_at at time zone 'America/Sao_Paulo') - interval '6 hours')::date) from check_ins c join real_users u on u.id = c.user_id where c.created_at >= w.a and c.created_at < w.b),
      'relatosAoVivo', (select count(*) from live_reports r join real_users u on u.id = r.user_id where r.created_at >= w.a and r.created_at < w.b),
      'rolesComRelato', (select count(distinct r.event_id) from live_reports r join real_users u on u.id = r.user_id where r.created_at >= w.a and r.created_at < w.b),
      'ativosNaSemana', (select count(distinct x.user_id) from activity x join real_users u on u.id = x.user_id where x.created_at >= w.a and x.created_at < w.b),
      'voltaramNa2aSemana', (select count(*) from real_users u where u.created_at >= w.a - interval '14 days' and u.created_at < w.b - interval '14 days'
          and exists (select 1 from activity x where x.user_id = u.id and x.created_at >= u.created_at + interval '7 days' and x.created_at < u.created_at + interval '14 days')),
      'entraramNa2aSemanaBase', (select count(*) from real_users u where u.created_at >= w.a - interval '14 days' and u.created_at < w.b - interval '14 days'),
      'entraramPorConvite', (select count(*) from real_users u where u.invited_by is not null and u.created_at >= w.a and u.created_at < w.b),
      'errosDeTela', (select count(*) from client_errors e where e.created_at >= w.a and e.created_at < w.b),
      'denuncias', (select count(*) from reports rp where rp.created_at >= w.a and rp.created_at < w.b)
    ) order by w.wk desc), '[]'::jsonb)
    from w
  );
end $$;
revoke execute on function public.beta_metrics(int) from public, anon;
grant execute on function public.beta_metrics(int) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job where jobname = 'fomo_nearby';
    perform cron.schedule('fomo_nearby', '*/30 21-23,0-5 * * *', 'select private.enqueue_nearby();'); -- 18h às 2h30 SP
  end if;
end $$;
