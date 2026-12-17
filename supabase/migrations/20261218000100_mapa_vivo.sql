-- FOMO 2.0 · 1.0 Mapa vivo
-- 1) Taxonomia controlada dos chips (venue_tags) + venues.tags validado por gatilho
-- 2) private.live_summary: UMA regra de agregação de relatos (peso por reputação, validade, mínimo),
--    usada por live_status (rolê) e por venues_live_in_bounds (lugar). No mapa de lugares, relatos de perfis
--    e rolês de demonstração nunca contam.
-- 3) venues_live_in_bounds: lugares ativos da área com estado ao vivo, sem identidade de ninguém
-- 4) app_events: instrumentação mínima (sem coordenadas, sem texto livre), 90 dias, só por RPC
-- Não altera dados existentes: tags começam vazias; os chips Bares/Baladas/Samba/Shows já saem do `kind`.

-- 1) Taxonomia ------------------------------------------------------------------------------------------
create table if not exists public.venue_tags (
  slug text primary key check (slug ~ '^[a-z_]{2,30}$'),
  label text not null check (char_length(label) between 2 and 40),
  position smallint not null,
  -- tipos de lugar (`venues.kind`) que já pertencem ao chip sem precisar de tag
  kinds text[] not null default '{}'
);
alter table public.venue_tags enable row level security;
drop policy if exists venue_tags_read on public.venue_tags;
create policy venue_tags_read on public.venue_tags for select to anon, authenticated using (true);
revoke insert, update, delete on public.venue_tags from anon, authenticated;
grant select on public.venue_tags to anon, authenticated;

insert into public.venue_tags (slug, label, position, kinds) values
  ('bares', 'Bares', 1, array['bar', 'pub']),
  ('baladas', 'Baladas', 2, array['balada']),
  ('samba', 'Samba', 3, array['samba']),
  ('shows', 'Shows', 4, array['casa_de_show']),
  ('musica_ao_vivo', 'Música ao vivo', 5, '{}'),
  ('rooftops', 'Rooftops', 6, '{}')
on conflict (slug) do update set label = excluded.label, position = excluded.position, kinds = excluded.kinds;

alter table public.venues add column if not exists tags text[] not null default '{}';
create index if not exists venues_tags_idx on public.venues using gin (tags);

create or replace function private.check_venue_tags()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.tags) t where not exists (select 1 from public.venue_tags vt where vt.slug = t)) then
    raise exception 'invalid_venue_tag' using errcode = '22023';
  end if;
  new.tags := array(select distinct t from unnest(new.tags) t order by t);
  return new;
end $$;
revoke execute on function private.check_venue_tags() from public, anon, authenticated;
drop trigger if exists venues_tags_check on public.venues;
create trigger venues_tags_check before insert or update of tags on public.venues
  for each row execute function private.check_venue_tags();

-- chips de um lugar = tags explícitas + chips que vêm do tipo
create or replace function private.venue_chips(p_kind text, p_tags text[])
returns text[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(vt.slug order by vt.position), '{}')
  from public.venue_tags vt
  where vt.slug = any(p_tags) or p_kind = any(vt.kinds);
$$;
revoke execute on function private.venue_chips(text, text[]) from public, anon, authenticated;

-- 2) Agregação única dos relatos ------------------------------------------------------------------------
create or replace function private.live_summary(p_event_ids uuid[], p_real_only boolean default true)
returns jsonb language sql stable set search_path = '' as $$
  with cfg as (select * from public.live_config limit 1),
  recent as (
    select r.*, least(3.0, 1 + (coalesce(p.level, 1) - 1) * 0.2 + coalesce(p.credibility_score, 0) / 100.0) as w
    from public.live_reports r
    join public.events e on e.id = r.event_id
    left join public.profiles p on p.id = r.user_id, cfg
    where r.event_id = any(p_event_ids)
      and r.created_at >= now() - make_interval(mins => cfg.report_ttl_min)
      and (not p_real_only or (not e.is_demo and not coalesce(p.is_demo, false)))
  ),
  agg as (
    select count(*) as n, max(created_at) as last_at,
      round(sum(crowd * w) / nullif(sum(w), 0))::int as crowd_weighted,
      mode() within group (order by vibe) as vibe,
      mode() within group (order by music) filter (where music is not null) as music,
      mode() within group (order by queue) as queue
    from recent
  )
  select jsonb_build_object(
    'reportsCount', agg.n,
    'lastReportAt', agg.last_at,
    'crowd', case when agg.n >= cfg.min_reports_to_show then greatest(1, least(4, agg.crowd_weighted)) end,
    'vibe', case when agg.n >= cfg.min_reports_to_show then agg.vibe end,
    'music', case when agg.n >= cfg.min_reports_to_show then agg.music end,
    'queue', case when agg.n >= cfg.min_reports_to_show then agg.queue end,
    'ttlMin', cfg.report_ttl_min,
    'minReports', cfg.min_reports_to_show
  )
  from agg, cfg;
$$;
revoke execute on function private.live_summary(uuid[], boolean) from public, anon, authenticated;

-- live_status (rolê) passa a usar a mesma regra; formato de saída igual ao anterior.
-- Rolê de demonstração continua com termômetro quando o modo demonstração está ligado (private.set_demo);
-- no mapa de lugares (abaixo) demonstração nunca conta.
create or replace function public.live_status(p_event_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('eventId', p_event_id)
    || (private.live_summary(array[p_event_id], false) - 'ttlMin' - 'minReports')
    || jsonb_build_object('timeline', coalesce((
      select jsonb_agg(jsonb_build_object('hour', to_char(h, 'HH24') || 'h', 'crowd', c) order by h)
      from (
        select date_trunc('hour', r.created_at at time zone 'America/Sao_Paulo') as h, round(avg(r.crowd))::int as c
        from public.live_reports r
        where r.event_id = p_event_id and r.created_at >= now() - interval '12 hours'
        group by 1
      ) t
    ), '[]'::jsonb));
$$;

-- 3) Lugares ao vivo na área ----------------------------------------------------------------------------
-- Só números agregados: nunca id, nome ou foto de quem relatou ou fez check-in. Exige conta, como events_in_bounds.
-- checkinsNow só aparece com 3 ou mais pessoas (abaixo disso o número identificaria alguém).
create or replace function public.venues_live_in_bounds(
  p_north double precision, p_south double precision, p_east double precision, p_west double precision,
  p_origin_lat double precision default null, p_origin_lng double precision default null,
  p_chip text default null,
  p_query text default null,
  p_limit int default 150
)
returns jsonb language sql stable security definer set search_path = '' as $$
  with q as (
    select nullif(lower(public.unaccent_text(btrim(coalesce(p_query, '')))), '') as term
  ),
  base as (
    select v.*, private.venue_chips(v.kind, v.tags) as chips,
      case when p_origin_lat is not null and p_origin_lng is not null
        then round(private.km(p_origin_lat, p_origin_lng, v.latitude, v.longitude) * 1000)::int end as dist
    from public.venues v, q
    where v.is_active
      and v.latitude between p_south and p_north
      and v.longitude between p_west and p_east
      and (p_chip is null or p_chip = any(private.venue_chips(v.kind, v.tags)))
      and (q.term is null
           or lower(public.unaccent_text(v.name)) like '%' || q.term || '%'
           or lower(public.unaccent_text(coalesce(v.neighborhood, ''))) like '%' || q.term || '%')
  ),
  live as (
    select b.*,
      private.live_summary(coalesce((
        select array_agg(e.id) from public.events e
        where e.venue_id = b.id and e.status = 'approved' and not e.is_demo
          and e.starts_at <= now() and coalesce(e.ends_at, e.starts_at + interval '8 hours') > now() - interval '3 hours'
      ), '{}'), true) as s,
      (select count(distinct c.user_id) from public.check_ins c
         join public.events e on e.id = c.event_id
         join public.profiles p on p.id = c.user_id
       where e.venue_id = b.id and not e.is_demo and not p.is_demo
         and e.status = 'approved' and e.starts_at <= now() and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now()
         and c.created_at >= now() - interval '6 hours' and c.visibility <> 'private') as checkins
    from base b
  ),
  ranked as (
    select l.*, (l.s->>'reportsCount')::int as n from live l
    order by ((l.s->>'reportsCount')::int > 0) desc, l.dist nulls last, l.name
    limit least(greatest(coalesce(p_limit, 150), 1), 300)
  )
  select jsonb_build_object(
    'serverTime', now(),
    'ttlMin', (select report_ttl_min from public.live_config limit 1),
    'freshMin', 30,
    'venues', coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'name', r.name, 'kind', r.kind, 'chips', to_jsonb(r.chips), 'neighborhood', r.neighborhood,
      'address', r.address, 'latitude', r.latitude, 'longitude', r.longitude, 'geoPrecision', r.geo_precision,
      'distanceM', r.dist,
      'live', jsonb_build_object(
        'reportsCount', r.n,
        'minReports', r.s->'minReports',
        'lastReportAt', r.s->'lastReportAt',
        'crowd', r.s->'crowd', 'vibe', r.s->'vibe', 'queue', r.s->'queue', 'music', r.s->'music'
      ),
      'checkinsNow', case when r.checkins >= 3 then r.checkins end
    ) order by (r.n > 0) desc, r.dist nulls last, r.name), '[]'::jsonb)
  )
  from ranked r;
$$;
revoke execute on function public.venues_live_in_bounds(double precision, double precision, double precision, double precision,
  double precision, double precision, text, text, int) from public, anon;
grant execute on function public.venues_live_in_bounds(double precision, double precision, double precision, double precision,
  double precision, double precision, text, text, int) to authenticated;

-- 4) Instrumentação mínima ------------------------------------------------------------------------------
create table if not exists public.app_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  props jsonb not null default '{}' check (pg_column_size(props) <= 512),
  created_at timestamptz not null default now()
);
create index if not exists app_events_created_idx on public.app_events (created_at);
create index if not exists app_events_name_idx on public.app_events (name, created_at);
alter table public.app_events enable row level security;
revoke all on public.app_events from public, anon, authenticated;

-- Nomes e chaves permitidos; valores só texto curto, número ou booleano. Nada de coordenada ou texto livre.
create or replace function public.log_app_event(p_name text, p_props jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  allowed_keys constant text[] := array['chip', 'venue_id', 'event_id', 'has_live', 'results', 'source', 'step', 'state', 'query_len'];
  clean jsonb := '{}';
  k text; v jsonb;
begin
  if p_name is null or p_name not in ('map_opened', 'search', 'chip_selected', 'venue_card_opened', 'venue_opened',
      'directions', 'report_started', 'report_sent', 'checkin_started', 'checkin_done', 'venue_saved', 'live_seen') then
    raise exception 'invalid_event' using errcode = '22023';
  end if;
  for k, v in select * from jsonb_each(coalesce(p_props, '{}')) loop
    if k = any(allowed_keys) and jsonb_typeof(v) in ('string', 'number', 'boolean')
       and (jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') <= 64) then
      clean := clean || jsonb_build_object(k, v);
    end if;
  end loop;
  if uid is null or not exists (select 1 from public.profiles where id = uid) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  -- limite por pessoa, para não virar vetor de custo (excedente é descartado em silêncio)
  if (select count(*) from public.app_events where user_id = uid and created_at > now() - interval '1 hour') >= 300 then
    return;
  end if;
  insert into public.app_events (user_id, name, props) values (uid, p_name, clean);
end $$;
revoke execute on function public.log_app_event(text, jsonb) from public, anon;
grant execute on function public.log_app_event(text, jsonb) to authenticated;

create or replace function private.purge_app_events()
returns int language sql security definer set search_path = '' as $$
  with d as (delete from public.app_events where created_at < now() - interval '90 days' returning 1)
  select count(*)::int from d;
$$;
revoke execute on function private.purge_app_events() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'fomo_purge_app_events') then
      perform cron.unschedule('fomo_purge_app_events');
    end if;
    perform cron.schedule('fomo_purge_app_events', '23 4 * * *', 'select private.purge_app_events();');
  end if;
end $$;
