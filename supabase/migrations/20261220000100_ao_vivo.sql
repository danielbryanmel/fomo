-- FOMO 2.0 · 1.1 Ao vivo por lugar
-- 1) Segurança: 7 funções SECURITY DEFINER antigas deixam de aceitar anônimo (todas só são usadas com conta;
--    convite e prévia de link leem tabelas). report_client_error continua aberta (erro antes do login).
-- 2) Confiabilidade: UM VOTO POR PESSOA na janela de validade (vale o relato mais recente de cada um).
--    Antes, com cooldown de 30 min e validade de 90, uma pessoa sozinha virava "3 relatos" e definia a lotação.
--    `reportsCount` passa a ser pessoas distintas; `reportsTotal` guarda o total bruto.
-- 3) Grau de confiança calculado no servidor (alta / media / baixa), a partir de pessoas e idade.
-- 4) venue_live(p_venue): bloco "Agora" da ficha do lugar (resumo + linha do tempo por hora, só horas com relato).
-- Relatar sem rolê marcado já existe (open_venue_night → submit_live_report, ambos exigem os Termos): não duplica.

-- 1) anônimo fora --------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.event_presence(uuid)', 'public.founder_spots()', 'public.hall_of_fame(integer)', 'public.hall_showcase()',
    'public.night_ranking()', 'public.profile_honors(uuid)', 'public.venue_credit(uuid)'] loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from public, anon', f);
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;

-- 2 e 3) agregação: um voto por pessoa + confiança ------------------------------------------------------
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
  -- um voto por pessoa: o relato mais recente de cada um (relato sem conta conta sozinho)
  votes as (
    select distinct on (coalesce(user_id::text, id::text)) *
    from recent order by coalesce(user_id::text, id::text), created_at desc
  ),
  agg as (
    select (select count(*) from votes) as people, (select count(*) from recent) as total,
      (select max(created_at) from recent) as last_at,
      (select round(sum(crowd * w) / nullif(sum(w), 0))::int from votes) as crowd_weighted,
      (select mode() within group (order by vibe) from votes) as vibe,
      (select mode() within group (order by music) filter (where music is not null) from votes) as music,
      (select mode() within group (order by queue) from votes) as queue
  )
  select jsonb_build_object(
    'reportsCount', agg.people,
    'reportsTotal', agg.total,
    'lastReportAt', agg.last_at,
    'crowd', case when agg.people >= cfg.min_reports_to_show then greatest(1, least(4, agg.crowd_weighted)) end,
    'vibe', case when agg.people >= cfg.min_reports_to_show then agg.vibe end,
    'music', case when agg.people >= cfg.min_reports_to_show then agg.music end,
    'queue', case when agg.people >= cfg.min_reports_to_show then agg.queue end,
    'confidence', case
      when agg.people = 0 then null
      when agg.people >= 3 and agg.last_at > now() - interval '30 minutes' then 'alta'
      when agg.people >= 2 and agg.last_at > now() - interval '60 minutes' then 'media'
      else 'baixa' end,
    'ttlMin', cfg.report_ttl_min,
    'minReports', cfg.min_reports_to_show
  )
  from agg, cfg;
$$;
revoke execute on function private.live_summary(uuid[], boolean) from public, anon, authenticated;

-- 4) bloco "Agora" da ficha do lugar -------------------------------------------------------------------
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
