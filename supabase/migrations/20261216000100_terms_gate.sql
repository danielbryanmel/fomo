-- Aceite dos Termos (com confirmação de 18+) exigido NO SERVIDOR antes das ações que publicam algo para
-- outras pessoas ou registram presença. Esconder botão no app não basta: aqui o banco recusa.
--
-- Exige o aceite (versão atual):
--   RPCs: add_place, add_to_group_chat, check_in, create_group, create_group_chat, create_poll, create_post,
--         create_story, invite_to_group, open_venue_night, reply_story, share_group_location,
--         start_conversation, submit_live_report, vote_poll
--   Inserção direta: check_ins, comments, events (sugerir rolê), messages, reviews,
--         arquivos em post-media e event-covers
-- Isento (de propósito): navegar, buscar, salvar, seguir, curtir, responder convite, preferências, editar
--   perfil, foto de perfil, apagar o que é seu, sair, excluir conta, "cheguei bem", denunciar e bloquear
--   (segurança nunca depende do aceite) e moderação.
--
-- Como: cada RPC da lista vira um "porteiro" em public que chama private.require_terms() e repassa para a
-- função original, movida para private como <nome>__impl SEM permissão para anon/authenticated (não há
-- atalho). Nas tabelas, políticas RESTRICTIVE (somam com as outras com E, não com OU).
-- A versão exigida fica no servidor (private.current_terms_version); mudar os termos = migração nova,
-- e todo mundo aceita de novo. accept_terms só aceita a versão atual.
--
-- Ordem segura de produção: 20261207000100 (cria accept_terms) → app novo publicado → esta migração.
-- Se esta entrar antes do app novo, o app antigo não tem como pedir o aceite.

create or replace function private.current_terms_version()
returns text language sql immutable set search_path = '' as $$ select '2026-12'::text $$;
revoke all on function private.current_terms_version() from public, anon, authenticated;

-- a pessoa logada aceitou a versão atual? (usada nas políticas, por isso authenticated executa)
create or replace function private.has_current_terms()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_prefs up
     where up.user_id = (select auth.uid())
       and up.terms_accepted_at is not null
       and up.terms_version = private.current_terms_version());
$$;
revoke all on function private.has_current_terms() from public, anon;
grant execute on function private.has_current_terms() to authenticated;

create or replace function private.require_terms()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not private.has_current_terms() then
    raise exception 'terms_required' using errcode = '42501', hint = 'accept_terms';
  end if;
end $$;
revoke all on function private.require_terms() from public, anon, authenticated;

-- aceite: só a versão atual
create or replace function public.accept_terms(p_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_version is null or btrim(p_version) <> private.current_terms_version() then
    raise exception 'invalid_version' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = uid) then
    raise exception 'profile_required' using errcode = '42501';
  end if;
  insert into public.user_prefs (user_id, terms_accepted_at, terms_version)
  values (uid, now(), private.current_terms_version())
  on conflict (user_id) do update set terms_accepted_at = excluded.terms_accepted_at, terms_version = excluded.terms_version;
end $$;
revoke execute on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;

-- preferências: mesmas chaves + qual versão o servidor exige e se a pessoa está em dia
create or replace function public.my_preferences()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('categories', up.pref_categories, 'styles', up.pref_styles, 'setAt', up.prefs_set_at,
    'nearby', up.push_nearby, 'nearbyAt', up.near_at, 'termsAcceptedAt', up.terms_accepted_at, 'termsVersion', up.terms_version)
  from public.user_prefs up where up.user_id = (select auth.uid())),
  jsonb_build_object('categories', '{}'::text[], 'styles', '{}'::text[], 'setAt', null, 'nearby', false, 'nearbyAt', null,
    'termsAcceptedAt', null, 'termsVersion', null))
  || jsonb_build_object('termsRequiredVersion', private.current_terms_version(), 'termsCurrent', private.has_current_terms());
$$;
revoke execute on function public.my_preferences() from public, anon;
grant execute on function public.my_preferences() to authenticated;

-- inserção direta: políticas RESTRICTIVE (valem junto com as que já existem)
drop policy if exists terms_required on public.check_ins;
create policy terms_required on public.check_ins as restrictive for insert to authenticated
  with check ((select private.has_current_terms()));
drop policy if exists terms_required on public.comments;
create policy terms_required on public.comments as restrictive for insert to authenticated
  with check ((select private.has_current_terms()));
drop policy if exists terms_required on public.events;
create policy terms_required on public.events as restrictive for insert to authenticated
  with check ((select private.has_current_terms()));
drop policy if exists terms_required on public.messages;
create policy terms_required on public.messages as restrictive for insert to authenticated
  with check ((select private.has_current_terms()));
drop policy if exists terms_required on public.reviews;
create policy terms_required on public.reviews as restrictive for insert to authenticated
  with check ((select private.has_current_terms()));
-- arquivos de post/story e capa de rolê (foto de perfil fica livre)
drop policy if exists terms_required_media on storage.objects;
create policy terms_required_media on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('post-media', 'event-covers') or (select private.has_current_terms()));

-- RPCs que exigem o aceite: porteiro em public, original em private sem acesso direto

-- add_place
alter function public.add_place(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision) set schema private;
alter function private.add_place(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision) rename to add_place__impl;
revoke all on function private.add_place__impl(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision) from public, anon, authenticated;
create function public.add_place(p_name text, p_lat double precision, p_lng double precision, p_address text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_neighborhood text DEFAULT NULL::text, p_osm_ref text DEFAULT NULL::text, p_my_lat double precision DEFAULT NULL::double precision, p_my_lng double precision DEFAULT NULL::double precision)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.add_place__impl($1, $2, $3, $4, $5, $6, $7, $8, $9);
end $$;
revoke all on function public.add_place(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision) from public, anon;
grant execute on function public.add_place(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision) to authenticated;

-- add_to_group_chat
alter function public.add_to_group_chat(p_conv uuid, p_members uuid[]) set schema private;
alter function private.add_to_group_chat(p_conv uuid, p_members uuid[]) rename to add_to_group_chat__impl;
revoke all on function private.add_to_group_chat__impl(p_conv uuid, p_members uuid[]) from public, anon, authenticated;
create function public.add_to_group_chat(p_conv uuid, p_members uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.add_to_group_chat__impl($1, $2);
end $$;
revoke all on function public.add_to_group_chat(p_conv uuid, p_members uuid[]) from public, anon;
grant execute on function public.add_to_group_chat(p_conv uuid, p_members uuid[]) to authenticated;

-- check_in
alter function public.check_in(p_event_id uuid, p_visibility text, p_reveal_minutes integer) set schema private;
alter function private.check_in(p_event_id uuid, p_visibility text, p_reveal_minutes integer) rename to check_in__impl;
revoke all on function private.check_in__impl(p_event_id uuid, p_visibility text, p_reveal_minutes integer) from public, anon, authenticated;
create function public.check_in(p_event_id uuid, p_visibility text, p_reveal_minutes integer DEFAULT 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.check_in__impl($1, $2, $3);
end $$;
revoke all on function public.check_in(p_event_id uuid, p_visibility text, p_reveal_minutes integer) from public, anon;
grant execute on function public.check_in(p_event_id uuid, p_visibility text, p_reveal_minutes integer) to authenticated;

-- create_group
alter function public.create_group(p_event_id uuid, p_name text, p_invitees uuid[]) set schema private;
alter function private.create_group(p_event_id uuid, p_name text, p_invitees uuid[]) rename to create_group__impl;
revoke all on function private.create_group__impl(p_event_id uuid, p_name text, p_invitees uuid[]) from public, anon, authenticated;
create function public.create_group(p_event_id uuid, p_name text, p_invitees uuid[] DEFAULT '{}'::uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.create_group__impl($1, $2, $3);
end $$;
revoke all on function public.create_group(p_event_id uuid, p_name text, p_invitees uuid[]) from public, anon;
grant execute on function public.create_group(p_event_id uuid, p_name text, p_invitees uuid[]) to authenticated;

-- create_group_chat
alter function public.create_group_chat(p_title text, p_members uuid[]) set schema private;
alter function private.create_group_chat(p_title text, p_members uuid[]) rename to create_group_chat__impl;
revoke all on function private.create_group_chat__impl(p_title text, p_members uuid[]) from public, anon, authenticated;
create function public.create_group_chat(p_title text, p_members uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.create_group_chat__impl($1, $2);
end $$;
revoke all on function public.create_group_chat(p_title text, p_members uuid[]) from public, anon;
grant execute on function public.create_group_chat(p_title text, p_members uuid[]) to authenticated;

-- create_poll
alter function public.create_poll(p_group uuid, p_question text, p_options text[]) set schema private;
alter function private.create_poll(p_group uuid, p_question text, p_options text[]) rename to create_poll__impl;
revoke all on function private.create_poll__impl(p_group uuid, p_question text, p_options text[]) from public, anon, authenticated;
create function public.create_poll(p_group uuid, p_question text, p_options text[])
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.create_poll__impl($1, $2, $3);
end $$;
revoke all on function public.create_poll(p_group uuid, p_question text, p_options text[]) from public, anon;
grant execute on function public.create_poll(p_group uuid, p_question text, p_options text[]) to authenticated;

-- create_post
alter function public.create_post(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean) set schema private;
alter function private.create_post(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean) rename to create_post__impl;
revoke all on function private.create_post__impl(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean) from public, anon, authenticated;
create function public.create_post(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid DEFAULT NULL::uuid, p_place_name text DEFAULT NULL::text, p_experience_date date DEFAULT NULL::date, p_category_id uuid DEFAULT NULL::uuid, p_rating numeric DEFAULT NULL::numeric, p_visibility text DEFAULT 'public'::text, p_declare_presence boolean DEFAULT false)
returns public.posts language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.create_post__impl($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);
end $$;
revoke all on function public.create_post(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean) from public, anon;
grant execute on function public.create_post(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean) to authenticated;

-- create_story
alter function public.create_story(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean) set schema private;
alter function private.create_story(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean) rename to create_story__impl;
revoke all on function private.create_story__impl(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean) from public, anon, authenticated;
create function public.create_story(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid DEFAULT NULL::uuid, p_caption text DEFAULT NULL::text, p_visibility text DEFAULT 'followers'::text, p_dual boolean DEFAULT false)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.create_story__impl($1, $2, $3, $4, $5, $6, $7, $8);
end $$;
revoke all on function public.create_story(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean) from public, anon;
grant execute on function public.create_story(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean) to authenticated;

-- invite_to_group
alter function public.invite_to_group(p_group uuid, p_invitees uuid[]) set schema private;
alter function private.invite_to_group(p_group uuid, p_invitees uuid[]) rename to invite_to_group__impl;
revoke all on function private.invite_to_group__impl(p_group uuid, p_invitees uuid[]) from public, anon, authenticated;
create function public.invite_to_group(p_group uuid, p_invitees uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.invite_to_group__impl($1, $2);
end $$;
revoke all on function public.invite_to_group(p_group uuid, p_invitees uuid[]) from public, anon;
grant execute on function public.invite_to_group(p_group uuid, p_invitees uuid[]) to authenticated;

-- open_venue_night
alter function public.open_venue_night(p_venue_id uuid) set schema private;
alter function private.open_venue_night(p_venue_id uuid) rename to open_venue_night__impl;
revoke all on function private.open_venue_night__impl(p_venue_id uuid) from public, anon, authenticated;
create function public.open_venue_night(p_venue_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.open_venue_night__impl($1);
end $$;
revoke all on function public.open_venue_night(p_venue_id uuid) from public, anon;
grant execute on function public.open_venue_night(p_venue_id uuid) to authenticated;

-- reply_story
alter function public.reply_story(p_story uuid, p_body text) set schema private;
alter function private.reply_story(p_story uuid, p_body text) rename to reply_story__impl;
revoke all on function private.reply_story__impl(p_story uuid, p_body text) from public, anon, authenticated;
create function public.reply_story(p_story uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.reply_story__impl($1, $2);
end $$;
revoke all on function public.reply_story(p_story uuid, p_body text) from public, anon;
grant execute on function public.reply_story(p_story uuid, p_body text) to authenticated;

-- share_group_location
alter function public.share_group_location(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer) set schema private;
alter function private.share_group_location(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer) rename to share_group_location__impl;
revoke all on function private.share_group_location__impl(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer) from public, anon, authenticated;
create function public.share_group_location(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer DEFAULT NULL::integer, p_minutes integer DEFAULT NULL::integer)
returns timestamp with time zone language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.share_group_location__impl($1, $2, $3, $4, $5);
end $$;
revoke all on function public.share_group_location(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer) from public, anon;
grant execute on function public.share_group_location(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer) to authenticated;

-- start_conversation
alter function public.start_conversation(p_other uuid) set schema private;
alter function private.start_conversation(p_other uuid) rename to start_conversation__impl;
revoke all on function private.start_conversation__impl(p_other uuid) from public, anon, authenticated;
create function public.start_conversation(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.start_conversation__impl($1);
end $$;
revoke all on function public.start_conversation(p_other uuid) from public, anon;
grant execute on function public.start_conversation(p_other uuid) to authenticated;

-- submit_live_report
alter function public.submit_live_report(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision) set schema private;
alter function private.submit_live_report(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision) rename to submit_live_report__impl;
revoke all on function private.submit_live_report__impl(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision) from public, anon, authenticated;
create function public.submit_live_report(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  return private.submit_live_report__impl($1, $2, $3, $4, $5, $6, $7);
end $$;
revoke all on function public.submit_live_report(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision) from public, anon;
grant execute on function public.submit_live_report(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision) to authenticated;

-- vote_poll
alter function public.vote_poll(p_poll uuid, p_option smallint) set schema private;
alter function private.vote_poll(p_poll uuid, p_option smallint) rename to vote_poll__impl;
revoke all on function private.vote_poll__impl(p_poll uuid, p_option smallint) from public, anon, authenticated;
create function public.vote_poll(p_poll uuid, p_option smallint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_terms();
  perform private.vote_poll__impl($1, $2);
end $$;
revoke all on function public.vote_poll(p_poll uuid, p_option smallint) from public, anon;
grant execute on function public.vote_poll(p_poll uuid, p_option smallint) to authenticated;
