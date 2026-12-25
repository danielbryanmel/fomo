-- R8 · Push no app instalado (Android/iOS) pelo serviço de push da Expo, na MESMA tabela das inscrições Web Push.
--
-- Por que a mesma tabela: as regras de quem recebe o quê (notificações, cutucadas de fim de semana, "perto de mim",
-- resumo do Desbravador, convites) já perguntam `exists (select 1 from push_subscriptions ...)`. Com uma coluna `kind`,
-- quem só usa o app instalado entra em todas elas sem reescrever nenhuma, e as preferências (push_nudges, pronome,
-- "avisar de rolê perto") valem igual para web e app.
--
-- Compatível com a Edge Function atual: push_claim continua com a mesma assinatura e passa a devolver só inscrições
-- web. A versão nova da função usa push_claim_all / push_done_all. Ordem segura: migração → função nova.
-- Tokens desativados: "DeviceNotRegistered" no envio ou no recibo (15 min depois) apaga o token; 10 falhas seguidas
-- de outro tipo também.

alter table public.push_subscriptions add column if not exists kind text not null default 'web';
alter table public.push_subscriptions add column if not exists platform text;
alter table public.push_subscriptions alter column p256dh drop not null, alter column auth drop not null;
alter table public.push_subscriptions add constraint push_subs_kind_chk check (
  (kind = 'web' and p256dh is not null and auth is not null and platform is null)
  or (kind = 'expo' and p256dh is null and auth is null and platform in ('ios', 'android')
      and endpoint ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,200}\]$')
);

-- recibos pendentes do serviço da Expo (o "entregue ou token morto" só vem depois). Ninguém do app lê.
create table if not exists public.push_tickets (
  id text primary key check (char_length(id) <= 100),
  sub_id uuid not null references public.push_subscriptions (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists push_tickets_created_idx on public.push_tickets (created_at);
alter table public.push_tickets enable row level security;
revoke all on public.push_tickets from public, anon, authenticated;

-- cadastro do token do aparelho (só o formato de token da Expo, só para a própria conta)
create or replace function public.save_native_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,200}\]$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  if p_platform is null or p_platform not in ('ios', 'android') then raise exception 'invalid_platform' using errcode = '22023'; end if;
  -- mesmo teto da web: 10 aparelhos/navegadores por conta; sai o mais antigo
  if (select count(*) from public.push_subscriptions where user_id = uid and endpoint <> p_token) >= 10 then
    delete from public.push_subscriptions where id = (select id from public.push_subscriptions where user_id = uid order by created_at limit 1);
  end if;
  -- o mesmo aparelho trocou de conta: o token passa para quem está logado agora
  insert into public.push_subscriptions (user_id, endpoint, kind, platform)
  values (uid, p_token, 'expo', p_platform)
  on conflict (endpoint) do update set user_id = uid, kind = 'expo', platform = excluded.platform, failures = 0;
end $$;
revoke all on function public.save_native_push_token(text, text) from public, anon;
grant execute on function public.save_native_push_token(text, text) to authenticated;
-- remover: a remove_push_subscription(p_endpoint) existente já serve (apaga pelo endpoint = token, só do próprio dono)

-- compatibilidade: a Edge Function atual só sabe falar Web Push
create or replace function public.push_claim(p_limit int default 200)
returns table (queue_id bigint, sub_id uuid, endpoint text, p256dh text, auth text, title text, body text, url text, tag text, image text)
language sql security definer set search_path = public as $$
  with q as (
    update push_queue set attempts = attempts + 1
    where id in (select id from push_queue where sent_at is null and attempts < 5 and created_at > now() - interval '1 day' order by id limit p_limit for update skip locked)
    returning *
  )
  select q.id, s.id, s.endpoint, s.p256dh, s.auth, q.title, q.body, q.url, q.tag, q.image
  from q join push_subscriptions s on s.user_id = q.user_id
  where s.kind = 'web';
$$;

-- versão nova: web e app juntos (um item da fila vai para todos os aparelhos da pessoa)
create or replace function public.push_claim_all(p_limit int default 200)
returns table (queue_id bigint, sub_id uuid, kind text, platform text, endpoint text, p256dh text, auth text,
               title text, body text, url text, tag text, image text)
language sql security definer set search_path = '' as $$
  with q as (
    update public.push_queue set attempts = attempts + 1
    where id in (select id from public.push_queue where sent_at is null and attempts < 5 and created_at > now() - interval '1 day'
                 order by id limit least(greatest(p_limit, 1), 500) for update skip locked)
    returning *
  )
  select q.id, s.id, s.kind, s.platform, s.endpoint, s.p256dh, s.auth, q.title, q.body, q.url, q.tag, q.image
  from q join public.push_subscriptions s on s.user_id = q.user_id;
$$;

-- resultado do envio: entregue, token morto (apaga), falha (conta; 10 seguidas apaga) e recibos a conferir
create or replace function public.push_done_all(p_sent bigint[], p_gone uuid[], p_ok uuid[], p_failed uuid[],
                                                p_ticket_ids text[] default '{}', p_ticket_subs uuid[] default '{}')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(array_length(p_ticket_ids, 1), 0) <> coalesce(array_length(p_ticket_subs, 1), 0) then
    raise exception 'ticket_mismatch' using errcode = '22023';
  end if;
  update public.push_queue set sent_at = now() where id = any(p_sent);
  delete from public.push_subscriptions where id = any(p_gone);
  update public.push_subscriptions set last_ok_at = now(), failures = 0 where id = any(p_ok);
  update public.push_subscriptions set failures = failures + 1 where id = any(p_failed);
  delete from public.push_subscriptions where id = any(p_failed) and failures >= 10;
  insert into public.push_tickets (id, sub_id)
  select t.id, t.sub_id from unnest(p_ticket_ids, p_ticket_subs) as t (id, sub_id)
  where exists (select 1 from public.push_subscriptions s where s.id = t.sub_id)
  on conflict (id) do nothing;
end $$;

-- recibos com mais de 15 min (antes disso a Expo ainda não sabe); os de mais de 1 dia já expiraram lá
create or replace function public.push_receipts_due(p_limit int default 300)
returns table (id text)
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_tickets where created_at < now() - interval '1 day';
  return query select t.id from public.push_tickets t where t.created_at < now() - interval '15 minutes'
    order by t.created_at limit least(greatest(p_limit, 1), 1000);
end $$;

create or replace function public.push_receipts_done(p_checked text[], p_gone text[])
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where id in (select sub_id from public.push_tickets where id = any(p_gone));
  delete from public.push_tickets where id = any(p_checked) or id = any(p_gone);
$$;

revoke all on function public.push_claim_all(int) from public, anon, authenticated;
revoke all on function public.push_done_all(bigint[], uuid[], uuid[], uuid[], text[], uuid[]) from public, anon, authenticated;
revoke all on function public.push_receipts_due(int) from public, anon, authenticated;
revoke all on function public.push_receipts_done(text[], text[]) from public, anon, authenticated;
grant execute on function public.push_claim_all(int) to service_role;
grant execute on function public.push_done_all(bigint[], uuid[], uuid[], uuid[], text[], uuid[]) to service_role;
grant execute on function public.push_receipts_due(int) to service_role;
grant execute on function public.push_receipts_done(text[], text[]) to service_role;

-- o próprio dono vê de que tipo é cada aparelho cadastrado (nada de chave)
grant select (kind, platform) on public.push_subscriptions to authenticated;
