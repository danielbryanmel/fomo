-- Rollback de 20261218000100_mapa_vivo.sql — volta o schema exatamente ao estado anterior.
-- ATENÇÃO: apaga a instrumentação (app_events) e as tags dos lugares. Exportar antes se houver dados a guardar.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from cron.job where jobname = 'fomo_purge_app_events') then
    perform cron.unschedule('fomo_purge_app_events');
  end if;
end $$;
drop function if exists private.purge_app_events();
drop function if exists public.log_app_event(text, jsonb);
drop table if exists public.app_events;
drop function if exists public.venues_live_in_bounds(double precision, double precision, double precision, double precision,
  double precision, double precision, text, text, int);

-- live_status volta à versão de 20261203000500_social_status.sql
create or replace function public.live_status(p_event_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with cfg as (select * from live_config limit 1),
  recent as (
    select r.*, least(3.0, 1 + (coalesce(p.level, 1) - 1) * 0.2 + coalesce(p.credibility_score, 0) / 100.0) as w
    from live_reports r left join profiles p on p.id = r.user_id, cfg
    where r.event_id = p_event_id and r.created_at >= now() - make_interval(mins => cfg.report_ttl_min)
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
    'eventId', p_event_id,
    'reportsCount', agg.n,
    'lastReportAt', agg.last_at,
    'crowd', case when agg.n >= cfg.min_reports_to_show then greatest(1, least(4, agg.crowd_weighted)) end,
    'vibe', case when agg.n >= cfg.min_reports_to_show then agg.vibe end,
    'music', case when agg.n >= cfg.min_reports_to_show then agg.music end,
    'queue', case when agg.n >= cfg.min_reports_to_show then agg.queue end,
    'timeline', coalesce((
      select jsonb_agg(jsonb_build_object('hour', to_char(h, 'HH24') || 'h', 'crowd', c) order by h)
      from (
        select date_trunc('hour', r.created_at at time zone 'America/Sao_Paulo') as h,
               round(avg(r.crowd))::int as c
        from live_reports r
        where r.event_id = p_event_id and r.created_at >= now() - interval '12 hours'
        group by 1
      ) t
    ), '[]'::jsonb)
  )
  from agg, cfg;
$$;
drop function if exists private.live_summary(uuid[], boolean);
drop function if exists private.venue_chips(text, text[]);
drop trigger if exists venues_tags_check on public.venues;
drop function if exists private.check_venue_tags();
drop index if exists public.venues_tags_idx;
alter table public.venues drop column if exists tags;
drop table if exists public.venue_tags;
