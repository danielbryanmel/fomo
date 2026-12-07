-- Termos e exclusão de conta seguros. É aqui que accept_terms() e delete_my_account() são criadas pela
-- primeira vez, já endurecidas (search_path vazio, identidade só pelo token, validações) e com EXECUTE
-- revogado de public/anon logo após o create, na mesma migração. O aceite dos termos fica em user_prefs
-- (sem acesso direto do app; colunas criadas em 20261207000050) e cada pessoa lê o próprio por my_preferences().
--
-- Problemas encontrados na auditoria de 07/12/2026:
--  1) events.moderated_by, reports.handled_by e user_xp_transactions.reviewed_by não tinham ON DELETE:
--     um moderador que já moderou algo não conseguia excluir a conta (erro de chave estrangeira).
--  2) events.created_by tinha ON DELETE CASCADE: excluir quem criou rolês aprovados apagava os rolês
--     e, em cascata, check-ins, relatos e grupos de OUTRAS pessoas.
--  3) Sobravam dados pessoais fora das cascatas: client_errors (ficava sem dono) e login_attempts (pelo @).
--
-- Regra nova: o que é da pessoa sai; o que é da comunidade (rolê aprovado, moderação feita) fica, sem autor.
-- Arquivos do Storage não podem ser apagados por SQL (trigger storage.protect_delete): o app apaga
-- avatars/ e post-media/ (inclui stories) antes de chamar delete_my_account().

-- 1) moderação feita continua existindo, sem o nome de quem moderou
alter table public.events drop constraint if exists events_moderated_by_fkey;
alter table public.events add constraint events_moderated_by_fkey
  foreign key (moderated_by) references public.profiles (id) on delete set null;

alter table public.reports drop constraint if exists reports_handled_by_fkey;
alter table public.reports add constraint reports_handled_by_fkey
  foreign key (handled_by) references public.profiles (id) on delete set null;

alter table public.user_xp_transactions drop constraint if exists user_xp_transactions_reviewed_by_fkey;
alter table public.user_xp_transactions add constraint user_xp_transactions_reviewed_by_fkey
  foreign key (reviewed_by) references public.profiles (id) on delete set null;

-- 2) rolê aprovado é conteúdo da comunidade: fica no mapa sem autor (as políticas comparam
--    created_by = auth.uid(), que com null é simplesmente falso)
alter table public.events alter column created_by drop not null;
alter table public.events drop constraint if exists events_created_by_fkey;
alter table public.events add constraint events_created_by_fkey
  foreign key (created_by) references public.profiles (id) on delete set null;

-- 3) aceite dos termos: versão obrigatória, perfil precisa existir, gravado em user_prefs (privado)
create or replace function public.accept_terms(p_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_version is null or char_length(btrim(p_version)) not between 1 and 20 then
    raise exception 'invalid_version' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = uid) then
    raise exception 'profile_required' using errcode = '42501';
  end if;
  insert into public.user_prefs (user_id, terms_accepted_at, terms_version)
  values (uid, now(), btrim(p_version))
  on conflict (user_id) do update set terms_accepted_at = excluded.terms_accepted_at, terms_version = excluded.terms_version;
end $$;
revoke execute on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;

-- 3b) cada pessoa lê só as próprias preferências, agora com o aceite dos termos (mesmas chaves de antes + 2 novas)
create or replace function public.my_preferences()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('categories', up.pref_categories, 'styles', up.pref_styles, 'setAt', up.prefs_set_at,
    'nearby', up.push_nearby, 'nearbyAt', up.near_at, 'termsAcceptedAt', up.terms_accepted_at, 'termsVersion', up.terms_version)
  from public.user_prefs up where up.user_id = (select auth.uid())),
  jsonb_build_object('categories', '{}'::text[], 'styles', '{}'::text[], 'setAt', null, 'nearby', false, 'nearbyAt', null,
    'termsAcceptedAt', null, 'termsVersion', null));
$$;
revoke execute on function public.my_preferences() from public, anon;
grant execute on function public.my_preferences() to authenticated;

-- 4) exclusão da própria conta: só quem está logado, só a própria conta
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  uname text;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select username into uname from public.profiles where id = uid;

  -- sugestões de rolê ainda em análise (só a pessoa e a moderação veem) saem junto;
  -- aprovados, encerrados e cancelados ficam como conteúdo da comunidade, sem autor
  delete from public.events where created_by = uid and status = 'pending';
  -- dados técnicos ligados à pessoa
  delete from public.client_errors where user_id = uid;
  if uname is not null then
    delete from public.login_attempts where lower(username) = lower(uname);
  end if;

  -- o login some; perfil, posts, stories, check-ins, relatos, mensagens, grupos, seguidores,
  -- notificações, push e preferências saem por cascata (ON DELETE CASCADE a partir de profiles)
  delete from auth.users where id = uid;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
