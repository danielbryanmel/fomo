-- Rollback de 20261220000100_ao_vivo.sql: devolve anônimo às 7 funções, volta live_summary à versão de 20261218000100_mapa_vivo.sql e remove venue_live.
drop function if exists public.venue_live(uuid);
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
do $$
declare f text;
begin
  foreach f in array array[
    'public.event_presence(uuid)', 'public.founder_spots()', 'public.hall_of_fame(integer)', 'public.hall_showcase()',
    'public.night_ranking()', 'public.profile_honors(uuid)', 'public.venue_credit(uuid)'] loop
    if to_regprocedure(f) is not null then
      execute format('grant execute on function %s to public', f);
      execute format('revoke execute on function %s from authenticated', f);
    end if;
  end loop;
end $$;
