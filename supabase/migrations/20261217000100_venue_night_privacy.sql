-- Privacidade da "noite do lugar" (open_venue_night).
--
-- Falha (teste H, 17/12/2026): ao abrir a noite, events.opened_by guardava quem abriu e events.created_by
-- recebia essa pessoa (ou o 1º moderador, que nem estava lá). Rolês são legíveis por anônimos, então
-- qualquer um descobria quem estava no lugar, mesmo com check-in "só amigos".
--
-- Correção estrutural:
--  1. Quem abriu vai para private.venue_night_openers (schema private, sem acesso de anon/authenticated,
--     RLS ligada e sem políticas). Só funções do servidor leem (limite de 5 noites/24 h por pessoa).
--  2. A noite passa a ser conteúdo da comunidade: created_by e moderated_by ficam nulos.
--  3. A coluna events.opened_by deixa de existir (nenhuma rota de leitura: SELECT, JOIN, RPC ou payload).
--  4. Noites já existentes: o vínculo é copiado para a tabela privada (com os valores antigos, só para o
--     rollback ser exato) e os campos públicos são limpos.
--
-- Ordem: precisa de 20261207000100 (events.created_by aceita nulo). Funciona antes OU depois da
-- terms_gate: atualiza private.open_venue_night__impl se a terms_gate já moveu a função; senão,
-- public.open_venue_night (e a terms_gate, depois, move esta versão normalmente).
-- Rollback: supabase/rollback/20261217000100_venue_night_privacy.rollback.sql (testado).

create table if not exists private.venue_night_openers (
  event_id uuid primary key references public.events (id) on delete cascade,
  -- excluir a conta apaga o vínculo
  user_id uuid not null references public.profiles (id) on delete cascade,
  opened_at timestamptz not null default now(),
  -- valores públicos antes desta migração, só para o rollback ser exato
  orig_created_by uuid references public.profiles (id) on delete set null,
  orig_moderated_by uuid references public.profiles (id) on delete set null
);
create index if not exists venue_night_openers_user_idx on private.venue_night_openers (user_id, opened_at);
alter table private.venue_night_openers enable row level security;
revoke all on table private.venue_night_openers from public, anon, authenticated;

-- noites já abertas: guarda o vínculo no privado e limpa o público (reaplicar não faz nada)
do $mig$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'events' and column_name = 'opened_by') then
    insert into private.venue_night_openers (event_id, user_id, opened_at, orig_created_by, orig_moderated_by)
    select e.id, e.opened_by, e.created_at, e.created_by, e.moderated_by
    from public.events e
    where e.opened_by is not null
    on conflict (event_id) do nothing;

    update public.events
    set created_by = null, moderated_by = null
    where id in (select event_id from private.venue_night_openers);

    alter table public.events drop column opened_by;
  end if;
end $mig$;

-- open_venue_night sem autor público
do $mig$
declare
  target text := case when to_regprocedure('private.open_venue_night__impl(uuid)') is not null
                      then 'private.open_venue_night__impl' else 'public.open_venue_night' end;
  body text := $body$
declare
  uid uuid := (select auth.uid());
  v public.venues;
  ev uuid;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'profile_required' using errcode = '42501'; end if;
  select * into v from public.venues where id = p_venue_id and is_active;
  if not found then raise exception 'venue_not_found' using errcode = '22023'; end if;

  -- já tem rolê aberto ou começando em até 3 h neste lugar (ligado a ele ou a até ~120 m)? usa esse
  select e.id into ev from public.events e
  where e.status = 'approved'
    and (e.venue_id = v.id or (abs(e.latitude - v.latitude) < 0.0011 and abs(e.longitude - v.longitude) < 0.0012))
    and e.starts_at <= now() + interval '3 hours'
    and coalesce(e.ends_at, e.starts_at + interval '10 hours') > now()
  order by (e.venue_id = v.id) desc, e.starts_at
  limit 1;
  if ev is not null then return ev; end if;

  if (select count(*) from private.venue_night_openers o where o.user_id = uid and o.opened_at > now() - interval '24 hours') >= 5 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  -- a noite é da comunidade: sem autor e sem moderador públicos
  insert into public.events (title, description, category_id, status, starts_at, ends_at, venue_name, address,
                             latitude, longitude, venue_id, created_by, moderated_by, moderated_at)
  values (left('Noite no ' || v.name, 120),
          'Rolê aberto no FOMO por quem está lá agora. Conte como está: lotação, fila e vibe.',
          v.category_id, 'approved', now() - interval '30 minutes', now() + interval '6 hours',
          v.name, v.address, v.latitude, v.longitude, v.id, null, null, now())
  returning id into ev;
  insert into private.venue_night_openers (event_id, user_id) values (ev, uid);
  return ev;
end
$body$;
begin
  execute format('create or replace function %s(p_venue_id uuid) returns uuid language plpgsql security definer set search_path = '''' as %L',
                 target, body);
  if target like 'private.%' then
    execute format('revoke all on function %s(uuid) from public, anon, authenticated', target);
  else
    execute format('revoke execute on function %s(uuid) from public, anon', target);
    execute format('grant execute on function %s(uuid) to authenticated', target);
  end if;
end $mig$;
