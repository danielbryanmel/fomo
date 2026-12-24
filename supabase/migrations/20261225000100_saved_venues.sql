-- R4 · Salvar lugar ("Quero ir" com lugares). PREPARADA, NÃO APLICADA (nem fomo-dev, nem produção).
-- Uma tabela privada, igual a saved_events: cada pessoa só vê, cria e apaga os próprios salvos.
-- Salvar não publica nada nem registra presença → fica fora do aceite dos Termos (como saved_events/saved_posts).
-- Nenhum dado existente é alterado. Rollback: supabase/rollback/20261225000100_saved_venues.rollback.sql

create table public.saved_venues (
  user_id uuid not null references public.profiles (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, venue_id)
);
comment on table public.saved_venues is 'Lugares salvos (privado). R4.';

-- "meus salvos mais recentes" e o limite por pessoa
create index saved_venues_user_recent_idx on public.saved_venues (user_id, created_at desc);

alter table public.saved_venues enable row level security;

create policy saved_venues_own on public.saved_venues for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.venues v where v.id = venue_id and v.is_active));

revoke all on public.saved_venues from anon;
grant select, insert, delete on public.saved_venues to authenticated;

-- Limite simples contra abuso (500 por pessoa). Mensagem em português para o app mostrar.
create or replace function private.saved_venues_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.saved_venues where user_id = new.user_id) >= 500 then
    raise exception 'Você já salvou 500 lugares. Tire algum antes de salvar outro.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function private.saved_venues_limit() from public, anon, authenticated;

create trigger saved_venues_limit before insert on public.saved_venues
  for each row execute function private.saved_venues_limit();
