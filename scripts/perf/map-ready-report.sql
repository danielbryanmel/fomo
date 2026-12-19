-- Relatório REAL do critério 1 da 1.0 ("mapa em até 2 s em 4G"): só leitura, só agregados, nenhuma identidade.
-- Rodar em produção (MCP execute_sql) uma vez por dia durante 7 dias após a publicação. Doc: docs/perf-1.0.md.
-- Fonte: app_events 'map_ready' (ms = do início da navegação até os lugares chegarem ao mapa, na rede da pessoa).
-- Entram: source = web_cold (abriu direto no mapa), state first_open ou repeat (fora: aba em segundo plano),
--         ms entre 1 e 120000 (acima disso a aba ficou parada; contado à parte em "descartados").
-- Critério: aberturas seguintes (repeat) com mediana <= 2000 ms e p90 <= 3000 ms, mínimo de 30 amostras na janela.
with base as (
  select created_at, user_id, (props->>'ms')::int as ms, props->>'state' as state, coalesce(props->>'step', 'unknown') as net
  from public.app_events
  where name = 'map_ready' and props->>'source' = 'web_cold' and created_at > now() - interval '7 days'
),
ok as (select * from base where state in ('first_open', 'repeat') and ms between 1 and 120000),
agg as (
  select state, net, count(*) n, count(distinct user_id) pessoas,
    round(percentile_cont(0.5) within group (order by ms))::int p50,
    round(percentile_cont(0.9) within group (order by ms))::int p90
  from ok group by grouping sets ((state, net), (state))
),
dia as (
  select to_char(created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') d, count(*) n,
    round(percentile_cont(0.5) within group (order by ms))::int p50,
    round(percentile_cont(0.9) within group (order by ms))::int p90
  from ok where state = 'repeat' group by 1
),
rep as (select * from agg where state = 'repeat' and net is null)
select json_build_object(
  'janela', '7 dias', 'gerado_em', now(),
  'veredito', case
    when coalesce((select n from rep), 0) < 30 then 'amostra insuficiente (' || coalesce((select n from rep), 0) || ' de 30)'
    when (select p50 from rep) <= 2000 and (select p90 from rep) <= 3000 then 'aprovado'
    else 'reprovado' end,
  'aberturas_seguintes', (select row_to_json(rep) from rep),
  'primeira_abertura', (select row_to_json(a) from agg a where state = 'first_open' and net is null),
  'por_rede', (select json_agg(json_build_object('state', state, 'rede', net, 'n', n, 'p50', p50, 'p90', p90) order by state, net) from agg where net is not null),
  'por_dia_seguintes', (select json_agg(dia order by d) from dia),
  'descartados', json_build_object(
    'segundo_plano', (select count(*) from base where state = 'hidden'),
    'acima_de_120s', (select count(*) from base where state in ('first_open', 'repeat') and ms > 120000),
    'antigos_sem_state', (select count(*) from base where state is null))
) as relatorio;
