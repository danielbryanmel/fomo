-- Desfaz 20261229000100_push_nativo.sql. Os tokens do app instalado (kind = 'expo') são apagados: as colunas
-- voltam a exigir chave Web Push. Quem tinha o app precisa ligar as notificações de novo depois de reaplicar.
revoke select (kind, platform) on public.push_subscriptions from authenticated;
drop function if exists public.push_receipts_done(text[], text[]);
drop function if exists public.push_receipts_due(int);
drop function if exists public.push_done_all(bigint[], uuid[], uuid[], uuid[], text[], uuid[]);
drop function if exists public.push_claim_all(int);
drop function if exists public.save_native_push_token(text, text);
drop table if exists public.push_tickets;

create or replace function public.push_claim(p_limit int default 200)
returns table (queue_id bigint, sub_id uuid, endpoint text, p256dh text, auth text, title text, body text, url text, tag text, image text)
language sql security definer set search_path = public as $$
  with q as (
    update push_queue set attempts = attempts + 1
    where id in (select id from push_queue where sent_at is null and attempts < 5 and created_at > now() - interval '1 day' order by id limit p_limit for update skip locked)
    returning *
  )
  select q.id, s.id, s.endpoint, s.p256dh, s.auth, q.title, q.body, q.url, q.tag, q.image
  from q join push_subscriptions s on s.user_id = q.user_id;
$$;

delete from public.push_subscriptions where kind = 'expo';
alter table public.push_subscriptions drop constraint if exists push_subs_kind_chk;
alter table public.push_subscriptions alter column p256dh set not null, alter column auth set not null;
alter table public.push_subscriptions drop column if exists platform;
alter table public.push_subscriptions drop column if exists kind;
