-- Desfaz 20261216000100_terms_gate: tira os porteiros, devolve as funções originais a public com as mesmas
-- permissões de antes, remove as políticas restritivas e volta accept_terms/my_preferences à versão da
-- 20261207000100. Nenhum dado é apagado (aceites gravados continuam).
-- Testado no PGlite: estado depois do rollback = estado antes da migração (scripts/rollback.test.mjs).
begin;

drop function public.add_place(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision);
alter function private.add_place__impl(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision) set schema public;
alter function public.add_place__impl(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision) rename to add_place;
revoke all on function public.add_place(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision) from public, anon;
grant execute on function public.add_place(p_name text, p_lat double precision, p_lng double precision, p_address text, p_kind text, p_neighborhood text, p_osm_ref text, p_my_lat double precision, p_my_lng double precision) to authenticated;

drop function public.add_to_group_chat(p_conv uuid, p_members uuid[]);
alter function private.add_to_group_chat__impl(p_conv uuid, p_members uuid[]) set schema public;
alter function public.add_to_group_chat__impl(p_conv uuid, p_members uuid[]) rename to add_to_group_chat;
revoke all on function public.add_to_group_chat(p_conv uuid, p_members uuid[]) from public, anon;
grant execute on function public.add_to_group_chat(p_conv uuid, p_members uuid[]) to authenticated;

drop function public.check_in(p_event_id uuid, p_visibility text, p_reveal_minutes integer);
alter function private.check_in__impl(p_event_id uuid, p_visibility text, p_reveal_minutes integer) set schema public;
alter function public.check_in__impl(p_event_id uuid, p_visibility text, p_reveal_minutes integer) rename to check_in;
revoke all on function public.check_in(p_event_id uuid, p_visibility text, p_reveal_minutes integer) from public, anon;
grant execute on function public.check_in(p_event_id uuid, p_visibility text, p_reveal_minutes integer) to authenticated;

drop function public.create_group(p_event_id uuid, p_name text, p_invitees uuid[]);
alter function private.create_group__impl(p_event_id uuid, p_name text, p_invitees uuid[]) set schema public;
alter function public.create_group__impl(p_event_id uuid, p_name text, p_invitees uuid[]) rename to create_group;
revoke all on function public.create_group(p_event_id uuid, p_name text, p_invitees uuid[]) from public, anon;
grant execute on function public.create_group(p_event_id uuid, p_name text, p_invitees uuid[]) to authenticated;

drop function public.create_group_chat(p_title text, p_members uuid[]);
alter function private.create_group_chat__impl(p_title text, p_members uuid[]) set schema public;
alter function public.create_group_chat__impl(p_title text, p_members uuid[]) rename to create_group_chat;
revoke all on function public.create_group_chat(p_title text, p_members uuid[]) from public, anon;
grant execute on function public.create_group_chat(p_title text, p_members uuid[]) to authenticated;

drop function public.create_poll(p_group uuid, p_question text, p_options text[]);
alter function private.create_poll__impl(p_group uuid, p_question text, p_options text[]) set schema public;
alter function public.create_poll__impl(p_group uuid, p_question text, p_options text[]) rename to create_poll;
revoke all on function public.create_poll(p_group uuid, p_question text, p_options text[]) from public, anon;
grant execute on function public.create_poll(p_group uuid, p_question text, p_options text[]) to authenticated;

drop function public.create_post(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean);
alter function private.create_post__impl(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean) set schema public;
alter function public.create_post__impl(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean) rename to create_post;
revoke all on function public.create_post(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean) from public, anon;
grant execute on function public.create_post(p_post_id uuid, p_body text, p_media jsonb, p_event_id uuid, p_place_name text, p_experience_date date, p_category_id uuid, p_rating numeric, p_visibility text, p_declare_presence boolean) to authenticated;

drop function public.create_story(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean);
alter function private.create_story__impl(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean) set schema public;
alter function public.create_story__impl(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean) rename to create_story;
revoke all on function public.create_story(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean) from public, anon;
grant execute on function public.create_story(p_id uuid, p_path text, p_width integer, p_height integer, p_event_id uuid, p_caption text, p_visibility text, p_dual boolean) to authenticated;

drop function public.invite_to_group(p_group uuid, p_invitees uuid[]);
alter function private.invite_to_group__impl(p_group uuid, p_invitees uuid[]) set schema public;
alter function public.invite_to_group__impl(p_group uuid, p_invitees uuid[]) rename to invite_to_group;
revoke all on function public.invite_to_group(p_group uuid, p_invitees uuid[]) from public, anon;
grant execute on function public.invite_to_group(p_group uuid, p_invitees uuid[]) to authenticated;

drop function public.open_venue_night(p_venue_id uuid);
alter function private.open_venue_night__impl(p_venue_id uuid) set schema public;
alter function public.open_venue_night__impl(p_venue_id uuid) rename to open_venue_night;
revoke all on function public.open_venue_night(p_venue_id uuid) from public, anon;
grant execute on function public.open_venue_night(p_venue_id uuid) to authenticated;

drop function public.reply_story(p_story uuid, p_body text);
alter function private.reply_story__impl(p_story uuid, p_body text) set schema public;
alter function public.reply_story__impl(p_story uuid, p_body text) rename to reply_story;
revoke all on function public.reply_story(p_story uuid, p_body text) from public, anon;
grant execute on function public.reply_story(p_story uuid, p_body text) to authenticated;

drop function public.share_group_location(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer);
alter function private.share_group_location__impl(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer) set schema public;
alter function public.share_group_location__impl(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer) rename to share_group_location;
revoke all on function public.share_group_location(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer) from public, anon;
grant execute on function public.share_group_location(p_group uuid, p_lat double precision, p_lng double precision, p_accuracy integer, p_minutes integer) to authenticated;

drop function public.start_conversation(p_other uuid);
alter function private.start_conversation__impl(p_other uuid) set schema public;
alter function public.start_conversation__impl(p_other uuid) rename to start_conversation;
revoke all on function public.start_conversation(p_other uuid) from public, anon;
grant execute on function public.start_conversation(p_other uuid) to authenticated;

drop function public.submit_live_report(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision);
alter function private.submit_live_report__impl(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision) set schema public;
alter function public.submit_live_report__impl(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision) rename to submit_live_report;
revoke all on function public.submit_live_report(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision) from public, anon;
grant execute on function public.submit_live_report(p_event_id uuid, p_crowd smallint, p_vibe text, p_music text, p_queue text, p_lat double precision, p_lng double precision) to authenticated;

drop function public.vote_poll(p_poll uuid, p_option smallint);
alter function private.vote_poll__impl(p_poll uuid, p_option smallint) set schema public;
alter function public.vote_poll__impl(p_poll uuid, p_option smallint) rename to vote_poll;
revoke all on function public.vote_poll(p_poll uuid, p_option smallint) from public, anon;
grant execute on function public.vote_poll(p_poll uuid, p_option smallint) to authenticated;

drop policy if exists terms_required on public.check_ins;
drop policy if exists terms_required on public.comments;
drop policy if exists terms_required on public.events;
drop policy if exists terms_required on public.messages;
drop policy if exists terms_required on public.reviews;
drop policy if exists terms_required_media on storage.objects;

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


drop function if exists private.require_terms();
drop function if exists private.has_current_terms();
drop function if exists private.current_terms_version();
commit;
