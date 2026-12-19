-- 1.0 Mapa vivo · escala: venues_live_in_bounds em duas fases.
-- Antes: calculava o ao vivo de TODOS os lugares da área e só depois cortava (10 mil lugares ≈ 1,45 s).
-- Agora: 1) marca, por índice, os lugares da área com relato válido;
--        2) ordena (ao vivo primeiro, depois distância) e corta no limite;
--        3) agrega (private.live_summary) e conta check-ins só dos lugares que vão ser devolvidos.
-- Mesma regra, mesmo formato de saída e mesmas permissões (só authenticated).
-- `materialized`: sem isso o planejador estima 1 linha e refaz a agregação uma vez por lugar (medido: 10,8 s)
-- e recalcula o resumo ao vivo uma vez por campo lido.

create or replace function public.venues_live_in_bounds(
  p_north double precision, p_south double precision, p_east double precision, p_west double precision,
  p_origin_lat double precision default null, p_origin_lng double precision default null,
  p_chip text default null,
  p_query text default null,
  p_limit int default 150
)
returns jsonb language sql stable security definer set search_path = '' as $$
  with cfg as (select report_ttl_min from public.live_config limit 1),
  q as (
    select nullif(lower(public.unaccent_text(btrim(coalesce(p_query, '')))), '') as term
  ),
  -- taxonomia lida uma vez (6 linhas); chips calculados na própria consulta (função à parte não é embutida
  -- por ter search_path fixo e rodaria uma vez por lugar)
  tax as materialized (select slug, position, kinds from public.venue_tags),
  base as materialized (
    select v.id, v.name, v.kind, v.neighborhood, v.address, v.latitude, v.longitude, v.geo_precision, v.tags,
      case when p_origin_lat is not null and p_origin_lng is not null
        then round(private.km(p_origin_lat, p_origin_lng, v.latitude, v.longitude) * 1000)::int end as dist
    from public.venues v, q
    where v.is_active
      and v.latitude between p_south and p_north
      and v.longitude between p_west and p_east
      and (p_chip is null or p_chip = any(v.tags) or v.kind = any(coalesce((select kinds from tax where slug = p_chip), '{}')))
      and (q.term is null
           or lower(public.unaccent_text(v.name)) like '%' || q.term || '%'
           or lower(public.unaccent_text(coalesce(v.neighborhood, ''))) like '%' || q.term || '%')
  ),
  -- 1 e 2) "tem relato válido agora?" por lugar, via índices (events_venue_idx + live_reports_event_idx);
  -- ordena e corta antes de qualquer agregação
  ranked as materialized (
    select b.*, exists (
      select 1 from public.events e
      join public.live_reports r on r.event_id = e.id
      left join public.profiles p on p.id = r.user_id
      where e.venue_id = b.id and e.status = 'approved' and not e.is_demo
        and e.starts_at <= now() and coalesce(e.ends_at, e.starts_at + interval '8 hours') > now() - interval '3 hours'
        and r.created_at >= now() - make_interval(mins => (select report_ttl_min from cfg))
        and not coalesce(p.is_demo, false)
    ) as hot
    from base b
    order by hot desc, b.dist nulls last, b.name
    limit least(greatest(coalesce(p_limit, 150), 1), 300)
  ),
  live as materialized (
    select r.*,
      (select coalesce(array_agg(t.slug order by t.position), '{}') from tax t where t.slug = any(r.tags) or r.kind = any(t.kinds)) as chips,
      -- 3) agrega só os lugares devolvidos
      case when r.hot then private.live_summary(coalesce((
        select array_agg(e.id) from public.events e
        where e.venue_id = r.id and e.status = 'approved' and not e.is_demo
          and e.starts_at <= now() and coalesce(e.ends_at, e.starts_at + interval '8 hours') > now() - interval '3 hours'
      ), '{}'), true) end as s,
      (select count(distinct c.user_id) from public.check_ins c
         join public.events e on e.id = c.event_id
         join public.profiles p on p.id = c.user_id
       where e.venue_id = r.id and not e.is_demo and not p.is_demo
         and e.status = 'approved' and e.starts_at <= now() and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now()
         and c.created_at >= now() - interval '6 hours' and c.visibility <> 'private') as checkins
    from ranked r
  )
  select jsonb_build_object(
    'serverTime', now(),
    'ttlMin', (select report_ttl_min from cfg),
    'freshMin', 30,
    'venues', coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'name', l.name, 'kind', l.kind, 'chips', to_jsonb(l.chips), 'neighborhood', l.neighborhood,
      'address', l.address, 'latitude', l.latitude, 'longitude', l.longitude, 'geoPrecision', l.geo_precision,
      'distanceM', l.dist,
      'live', jsonb_build_object(
        'reportsCount', coalesce((l.s->>'reportsCount')::int, 0),
        'minReports', coalesce(l.s->'minReports', to_jsonb((select min_reports_to_show from public.live_config limit 1))),
        'lastReportAt', l.s->'lastReportAt',
        'crowd', l.s->'crowd', 'vibe', l.s->'vibe', 'queue', l.s->'queue', 'music', l.s->'music'
      ),
      'checkinsNow', case when l.checkins >= 3 then l.checkins end
    ) order by l.hot desc, l.dist nulls last, l.name), '[]'::jsonb)
  )
  from live l;
$$;
revoke execute on function public.venues_live_in_bounds(double precision, double precision, double precision, double precision,
  double precision, double precision, text, text, int) from public, anon;
grant execute on function public.venues_live_in_bounds(double precision, double precision, double precision, double precision,
  double precision, double precision, text, text, int) to authenticated;
