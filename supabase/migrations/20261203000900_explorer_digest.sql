-- 1) Selo "Desbravador": quem colocou um lugar no mapa e ele continuou no ar por 7 dias.
-- 2) Resumo semanal para a moderação (domingo 18h de Brasília): lugares novos e sugestões esperando.

alter table public.profile_honors drop constraint if exists profile_honors_kind_check;
alter table public.profile_honors add constraint profile_honors_kind_check
  check (kind in ('hall_of_fame', 'night_top', 'ambassador', 'explorer'));

create or replace function private.grant_explorer_honors()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with novos as (
    select v.created_by as uid, count(*) as qtd
    from venues v
    join profiles p on p.id = v.created_by and not coalesce(p.is_demo, false)
    where v.source = 'comunidade' and v.is_active and v.created_by is not null
      and v.created_at < now() - interval '7 days'
    group by v.created_by
  ), ins as (
    insert into profile_honors (user_id, kind, label)
    select uid, 'explorer', 'Desbravador: colocou lugar no mapa' from novos
    on conflict do nothing
    returning 1
  )
  select count(*) into n from ins;
  return n;
end $$;
revoke execute on function private.grant_explorer_honors() from public, anon, authenticated;

create or replace function private.enqueue_mod_digest()
returns int language plpgsql security definer set search_path = public as $$
declare lugares int; sugestoes int; b text; n int;
begin
  select count(*) into lugares from venues where source = 'comunidade' and is_active and created_at > now() - interval '7 days';
  select count(*) into sugestoes from events where status = 'pending';
  if lugares = 0 and sugestoes = 0 then return 0; end if;
  b := case
         when sugestoes > 0 and lugares > 0 then sugestoes || ' sugestão(ões) esperando e ' || lugares || ' lugar(es) novo(s) no mapa esta semana.'
         when sugestoes > 0 then sugestoes || ' sugestão(ões) de rolê esperando resposta.'
         else lugares || ' lugar(es) novo(s) no mapa esta semana. Dá uma olhada se está tudo certo.'
       end;
  insert into push_queue (user_id, title, body, url, tag)
  select p.id, 'Resumo da moderação', left(b, 240), '/moderation', 'mod_digest'
  from profiles p
  where p.is_moderator and not coalesce(p.is_demo, false)
    and exists (select 1 from push_subscriptions s where s.user_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function private.enqueue_mod_digest() from public, anon, authenticated;

-- quem colocou o lugar no mapa aparece na página dele (só o @)
create or replace function public.venue_credit(p_venue uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('username', p.username, 'userId', p.id)
  from venues v join profiles p on p.id = v.created_by
  where v.id = p_venue and v.is_active and v.source = 'comunidade' and not coalesce(p.is_demo, false);
$$;
revoke execute on function public.venue_credit(uuid) from public;
grant execute on function public.venue_credit(uuid) to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job where jobname in ('fomo_explorer', 'fomo_mod_digest');
    perform cron.schedule('fomo_explorer', '17 15 * * *', 'select private.grant_explorer_honors();');
    perform cron.schedule('fomo_mod_digest', '0 21 * * 0', 'select private.enqueue_mod_digest();');
  end if;
end $$;
