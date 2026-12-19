-- 1.0 Mapa vivo · registros de uso (app_events): direito de oposição (LGPD art. 18 §2) e "sem texto livre" por construção.
-- 1) Quem desliga "Ajudar a melhorar o app" deixa de ser registrado e tem os registros apagados na hora.
-- 2) Valores de texto só podem ser identificadores curtos (slug, uuid, código): sem espaço, sem frase, sem coordenada em texto.
-- Não altera dados existentes de ninguém que não peça.

create table if not exists private.usage_optout (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.usage_optout enable row level security;
revoke all on private.usage_optout from public, anon, authenticated;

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

-- Liga/desliga os registros de uso da própria conta. Desligar apaga na hora o que já foi registrado.
create or replace function public.set_usage_metrics(p_enabled boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_enabled is null then
    raise exception 'invalid_value' using errcode = '22023';
  end if;
  if p_enabled then
    delete from private.usage_optout where user_id = uid;
  else
    insert into private.usage_optout (user_id) values (uid) on conflict (user_id) do nothing;
    delete from public.app_events where user_id = uid;
  end if;
  return p_enabled;
end $$;
revoke execute on function public.set_usage_metrics(boolean) from public, anon;
grant execute on function public.set_usage_metrics(boolean) to authenticated;

create or replace function public.my_usage_metrics()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and not exists (select 1 from private.usage_optout where user_id = auth.uid());
$$;
revoke execute on function public.my_usage_metrics() from public, anon;
grant execute on function public.my_usage_metrics() to authenticated;
