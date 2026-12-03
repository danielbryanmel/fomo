-- Entrar com @: registro de erros por @ (freio contra adivinhar senha). Só a função do servidor usa.
create table if not exists public.login_attempts (
  id bigserial primary key,
  username text not null,
  at timestamptz not null default now()
);
create index if not exists login_attempts_user_at on public.login_attempts (username, at desc);
alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon, authenticated;

create or replace function public.login_failures(p_username text)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from login_attempts where username = lower(p_username) and at > now() - interval '15 minutes';
$$;
create or replace function public.login_failed(p_username text)
returns void language sql security definer set search_path = public as $$
  delete from login_attempts where at < now() - interval '1 day';
  insert into login_attempts (username) values (lower(p_username));
$$;
revoke execute on function public.login_failures(text), public.login_failed(text) from public, anon, authenticated;
grant execute on function public.login_failures(text), public.login_failed(text) to service_role;
