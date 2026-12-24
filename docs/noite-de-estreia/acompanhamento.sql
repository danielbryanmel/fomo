-- Noite de estreia · acompanhamento (SOMENTE LEITURA, só contagens; nenhum id, nome ou e-mail sai daqui).
-- Rodar no SQL Editor de produção durante e depois da noite. Ajuste :inicio para o horário combinado.
-- Exclui rolês de demonstração (events.is_demo).
with janela as (select timestamptz '2026-12-27 21:00-03' as inicio, timestamptz '2026-12-28 04:00-03' as fim),
ev as (select name, user_id, created_at from public.app_events, janela where created_at between inicio and fim),
rel as (select r.* from public.live_reports r join public.events e on e.id = r.event_id, janela
        where not coalesce(e.is_demo, false) and r.created_at between inicio and fim),
chk as (select c.* from public.check_ins c join public.events e on e.id = c.event_id, janela
        where not coalesce(e.is_demo, false) and c.created_at between inicio and fim)
select
  (select count(distinct user_id) from ev)                                         as pessoas_que_abriram,
  (select count(*) from ev where name = 'map_opened')                              as aberturas_do_mapa,
  (select count(distinct user_id) from ev where name = 'checkin_started')          as pessoas_que_comecaram_checkin,
  (select count(distinct user_id) from chk)                                         as pessoas_com_checkin,
  (select count(distinct user_id) from ev where name = 'report_started')           as pessoas_que_comecaram_relato,
  (select count(distinct user_id) from rel)                                         as pessoas_que_relataram,
  (select count(*) from rel)                                                        as relatos,
  (select count(distinct event_id) from rel)                                        as lugares_com_relato,
  (select round(avg(extract(epoch from (r.created_at - c.created_at)) / 60)::numeric, 1)
     from rel r join chk c on c.user_id = r.user_id and c.event_id = r.event_id and r.created_at >= c.created_at)
                                                                                    as minutos_checkin_ate_relato,
  (select json_object_agg(h, n) from (select to_char(created_at at time zone 'America/Sao_Paulo', 'HH24') h, count(*) n
     from rel group by 1 order by 1) x)                                             as relatos_por_hora;
