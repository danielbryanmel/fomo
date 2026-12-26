-- Sprint RC · Registros de uso: 3 nomes novos na lista fechada. PREPARADA, NÃO APLICADA (nem fomo-dev, nem produção).
--   venue_shared       compartilhou um lugar pela ficha (props: venue_id)
--   invite_shared      "Chamar a galera" depois do relato (props: event_id)
--   base_place_opened  abriu um lugar da base aberta pela busca (props: venue_id = id do lugar da base, results)
-- Só a lista de nomes muda; chaves permitidas, opt-out, limite por hora e permissões continuam iguais.
-- O app já envia esses eventos; sem esta migração o servidor recusa e o app ignora (fire-and-forget).
-- Rollback: supabase/rollback/20261227000100_app_events_share.rollback.sql (volta a função anterior).

create or replace function public.log_app_event(p_name text, p_props jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  allowed_keys constant text[] := array['chip', 'venue_id', 'event_id', 'has_live', 'results', 'source', 'step', 'state', 'query_len', 'ms'];
  clean jsonb := '{}';
  k text; v jsonb;
begin
  if p_name is null or p_name not in ('map_opened', 'search', 'chip_selected', 'venue_card_opened', 'venue_opened',
      'directions', 'report_started', 'report_sent', 'checkin_started', 'checkin_done', 'venue_saved', 'live_seen', 'map_ready',
      'venue_shared', 'invite_shared', 'base_place_opened') then
    raise exception 'invalid_event' using errcode = '22023';
  end if;
  for k, v in select * from jsonb_each(coalesce(p_props, '{}')) loop
    if k = any(allowed_keys) and jsonb_typeof(v) in ('string', 'number', 'boolean')
       and (jsonb_typeof(v) <> 'string' or (v #>> '{}') ~ '^[A-Za-z0-9_.:-]{1,64}$') then
      clean := clean || jsonb_build_object(k, v);
    end if;
  end loop;
  if uid is null or not exists (select 1 from public.profiles where id = uid) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from private.usage_optout where user_id = uid) then
    return; -- a pessoa recusou os registros de uso
  end if;
  -- limite por pessoa, para não virar vetor de custo (excedente é descartado em silêncio)
  if (select count(*) from public.app_events where user_id = uid and created_at > now() - interval '1 hour') >= 300 then
    return;
  end if;
  insert into public.app_events (user_id, name, props) values (uid, p_name, clean);
end $$;
revoke execute on function public.log_app_event(text, jsonb) from public, anon;
grant execute on function public.log_app_event(text, jsonb) to authenticated;
