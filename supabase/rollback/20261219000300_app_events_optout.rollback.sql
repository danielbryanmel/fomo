-- Rollback de 20261219000300_app_events_optout.sql: volta log_app_event à versão de 20261219000100_app_events_map_ready.sql
-- e remove a recusa (as preferências de recusa gravadas se perdem; os registros apagados não voltam).
drop function if exists public.set_usage_metrics(boolean);
drop function if exists public.my_usage_metrics();
drop table if exists private.usage_optout;
create or replace function public.log_app_event(p_name text, p_props jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  allowed_keys constant text[] := array['chip', 'venue_id', 'event_id', 'has_live', 'results', 'source', 'step', 'state', 'query_len', 'ms'];
  clean jsonb := '{}';
  k text; v jsonb;
begin
  if p_name is null or p_name not in ('map_opened', 'search', 'chip_selected', 'venue_card_opened', 'venue_opened',
      'directions', 'report_started', 'report_sent', 'checkin_started', 'checkin_done', 'venue_saved', 'live_seen', 'map_ready') then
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
