-- Rollback de 20261219000200_venues_live_perf.sql: volta venues_live_in_bounds à versão de 20261218000100_mapa_vivo.sql.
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
