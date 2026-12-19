-- 1.2 · Privacidade dos perfis no banco e na API (não só na tela).
-- Antes: anon e authenticated liam TODAS as colunas de profiles (modo discreto, quem convidou, visibilidade padrão
-- do check-in, notificações, pronome, moderador, trocas de @), e 8 funções devolviam o perfil inteiro de outras pessoas.
-- Depois:
--  * leitura direta da tabela só nas colunas públicas (permissão por coluna para anon e authenticated);
--  * a própria pessoa lê as suas colunas privadas por my_profile() (SECURITY DEFINER, só a própria linha);
--  * as 8 funções devolvem só as colunas públicas (private.public_profile_json).
-- Gerada por scripts/gen-1.2-profiles.mjs. Não altera dados.

create or replace function private.public_profile_json(j jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(j) as e(k, v)
  where k = any (array['id', 'username', 'display_name', 'avatar_url', 'bio', 'city', 'is_private', 'level', 'xp', 'credibility_score', 'total_experiences', 'total_reviews', 'followers_count', 'following_count', 'created_at', 'is_demo']::text[]);
$$;
revoke execute on function private.public_profile_json(jsonb) from public, anon, authenticated;

revoke select on public.profiles from anon, authenticated;
revoke select (push_nudges, pronoun) on public.profiles from authenticated;
grant select (id, username, display_name, avatar_url, bio, city, is_private, level, xp, credibility_score, total_experiences, total_reviews, followers_count, following_count, created_at, is_demo) on public.profiles to anon, authenticated;

-- A própria linha, completa (configurações, modo discreto, notificações). Nunca devolve a linha de outra pessoa.
create or replace function public.my_profile()
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(p) from public.profiles p where p.id = auth.uid();
$$;
revoke execute on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

CREATE OR REPLACE FUNCTION public.conversation_info(p_conv uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
  select jsonb_build_object('id', c.id, 'isGroup', c.is_group, 'title', c.title, 'createdBy', c.created_by,
    'members', (select coalesce(jsonb_agg(private.public_profile_json(to_jsonb(p)) order by p.username), '[]'::jsonb)
                from conversation_members m join profiles p on p.id = m.user_id where m.conversation_id = c.id))
  from conversations c where c.id = p_conv and private.is_conversation_member(c.id);
$function$;

CREATE OR REPLACE FUNCTION public.event_friends(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
  select coalesce(jsonb_agg(private.public_profile_json(to_jsonb(p)) order by p.username), '[]'::jsonb)
  from profiles p
  where p.id <> auth.uid()
    and exists (select 1 from follows f where f.follower_id = auth.uid() and f.followee_id = p.id and f.status = 'accepted')
    and not private.is_blocked(auth.uid(), p.id)
    and (
      exists (select 1 from check_ins ci where ci.user_id = p.id and ci.event_id = p_event_id
              and private.can_view_item(auth.uid(), ci.user_id, ci.visibility)
              and (ci.reveal_at is null or ci.reveal_at <= now()))
      or exists (select 1 from group_members gm join groups g on g.id = gm.group_id
                 where g.event_id = p_event_id and gm.user_id = p.id and gm.status = 'going'
                   and private.is_group_member(g.id))
    );
$function$;

CREATE OR REPLACE FUNCTION public.group_json(p_group uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
  select jsonb_build_object(
    'id', g.id, 'name', g.name, 'ownerId', g.owner_id, 'createdAt', g.created_at,
    'event', jsonb_build_object('id', e.id, 'title', e.title, 'venueName', e.venue_name, 'startsAt', e.starts_at, 'endsAt', e.ends_at),
    'myStatus', (select status from group_members where group_id = g.id and user_id = auth.uid()),
    'counts', (select jsonb_build_object(
        'going', count(*) filter (where status = 'going'), 'maybe', count(*) filter (where status = 'maybe'),
        'invited', count(*) filter (where status = 'invited'), 'declined', count(*) filter (where status = 'declined'))
      from group_members where group_id = g.id),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('status', m.status, 'profile', private.public_profile_json(to_jsonb(p)))
        order by case m.status when 'going' then 0 when 'maybe' then 1 when 'invited' then 2 else 3 end, p.username), '[]'::jsonb)
      from group_members m join profiles p on p.id = m.user_id where m.group_id = g.id),
    'polls', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', pl.id, 'question', pl.question, 'options', to_jsonb(pl.options), 'createdBy', pl.created_by, 'createdAt', pl.created_at,
        'votes', (select to_jsonb(array_agg((select count(*) from group_poll_votes v where v.poll_id = pl.id and v.option = i - 1) order by i))
                  from generate_series(1, array_length(pl.options, 1)) i),
        'myVote', (select v.option from group_poll_votes v where v.poll_id = pl.id and v.user_id = auth.uid())
      ) order by pl.created_at desc), '[]'::jsonb)
      from group_polls pl where pl.group_id = g.id)
  )
  from groups g join events e on e.id = g.event_id
  where g.id = p_group and private.is_group_member(g.id);
$function$;

CREATE OR REPLACE FUNCTION public.group_locations_json(p_group uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('profile', private.public_profile_json(to_jsonb(p)), 'latitude', l.latitude, 'longitude', l.longitude,
      'accuracyM', l.accuracy_m, 'updatedAt', l.updated_at, 'expiresAt', l.expires_at) order by l.updated_at desc), '[]'::jsonb)
  from group_locations l join profiles p on p.id = l.user_id
  where l.group_id = p_group and l.expires_at > now()
    and (l.user_id = auth.uid() or (private.is_group_active_member(p_group)
         and exists (select 1 from group_members gm where gm.group_id = p_group and gm.user_id = l.user_id and gm.status in ('going', 'maybe'))));
$function$;

CREATE OR REPLACE FUNCTION public.inbox()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t."lastAt" desc), '[]'::jsonb) from (
    select c.id as "id", c.last_message_at as "lastAt", c.is_group as "isGroup", c.title as "title",
      case when not c.is_group then (select private.public_profile_json(to_jsonb(p)) from conversation_members om join profiles p on p.id = om.user_id
        where om.conversation_id = c.id and om.user_id <> auth.uid() limit 1) end as "other",
      case when c.is_group then (select coalesce(jsonb_agg(private.public_profile_json(to_jsonb(p))), '[]'::jsonb) from (
        select p.* from conversation_members om join profiles p on p.id = om.user_id
        where om.conversation_id = c.id and om.user_id <> auth.uid() order by p.username limit 3) p) end as "members",
      (select count(*) from conversation_members om where om.conversation_id = c.id)::int as "memberCount",
      (select jsonb_build_object('body', m.body, 'senderId', m.sender_id, 'createdAt', m.created_at, 'replyLabel', m.reply_label,
          'senderName', (select username from profiles where id = m.sender_id))
        from messages m where m.conversation_id = c.id order by m.created_at desc limit 1) as "last",
      exists (select 1 from messages m where m.conversation_id = c.id and m.sender_id <> auth.uid()
              and m.created_at > coalesce(me.last_read_at, '-infinity')) as "unread",
      c.is_group or exists (select 1 from conversation_members om join follows f
                on f.follower_id = auth.uid() and f.followee_id = om.user_id and f.status = 'accepted'
              where om.conversation_id = c.id and om.user_id <> auth.uid()) as "iFollow",
      c.is_group or exists (select 1 from messages m where m.conversation_id = c.id and m.sender_id = auth.uid()) as "replied"
    from conversation_members me join conversations c on c.id = me.conversation_id
    where me.user_id = auth.uid()
      and (c.is_group or exists (select 1 from messages m where m.conversation_id = c.id))
  ) t;
$function$;

CREATE OR REPLACE FUNCTION public.stories_tray()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
  with vis as (
    select s.* from stories s
    where s.expires_at > now()
      and (s.author_id = auth.uid()
           or (exists (select 1 from follows f where f.follower_id = auth.uid() and f.followee_id = s.author_id and f.status = 'accepted')
               and private.can_view_item(auth.uid(), s.author_id, s.visibility)))
  ), per as (
    select v.author_id,
      jsonb_agg(jsonb_build_object(
        'id', v.id, 'path', v.storage_path, 'width', v.width, 'height', v.height, 'caption', v.caption,
        'isDual', v.is_dual, 'createdAt', v.created_at, 'expiresAt', v.expires_at, 'visibility', v.visibility,
        'event', (select jsonb_build_object('id', e.id, 'title', e.title) from events e where e.id = v.event_id),
        'seen', exists (select 1 from story_views sv where sv.story_id = v.id and sv.viewer_id = auth.uid()),
        'liked', exists (select 1 from story_likes sl where sl.story_id = v.id and sl.user_id = auth.uid()),
        'views', case when v.author_id = auth.uid() then (select count(*) from story_views sv where sv.story_id = v.id) end,
        'likes', case when v.author_id = auth.uid() then (select count(*) from story_likes sl where sl.story_id = v.id) end
      ) order by v.created_at) as items,
      max(v.created_at) as latest,
      bool_or(v.author_id <> auth.uid() and not exists (select 1 from story_views sv where sv.story_id = v.id and sv.viewer_id = auth.uid())) as unseen
    from vis v group by v.author_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('author', private.public_profile_json(to_jsonb(p)), 'stories', per.items, 'hasUnseen', coalesce(per.unseen, false), 'latestAt', per.latest)
    order by (per.author_id = auth.uid()) desc, coalesce(per.unseen, false) desc, per.latest desc), '[]'::jsonb)
  from per join profiles p on p.id = per.author_id;
$function$;

CREATE OR REPLACE FUNCTION public.story_viewers(p_story uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('profile', private.public_profile_json(to_jsonb(p)), 'viewedAt', v.viewed_at,
      'liked', exists (select 1 from story_likes sl where sl.story_id = v.story_id and sl.user_id = v.viewer_id))
    order by exists (select 1 from story_likes sl where sl.story_id = v.story_id and sl.user_id = v.viewer_id) desc, v.viewed_at desc), '[]'::jsonb)
  from story_views v join profiles p on p.id = v.viewer_id join stories s on s.id = v.story_id
  where v.story_id = p_story and s.author_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION public.suggested_people(p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
  with me as (select auth.uid() id),
  cand as (
    select p.*,
      (select count(*) from follows a join follows b on b.follower_id = a.followee_id
        where a.follower_id = (select id from me) and a.status = 'accepted'
          and b.followee_id = p.id and b.status = 'accepted')::int as mutuals,
      exists (select 1 from follows f where f.follower_id = p.id and f.followee_id = (select id from me) and f.status = 'accepted') as follows_me,
      (select count(distinct a.event_id) from check_ins a join check_ins b on b.event_id = a.event_id
        where a.user_id = (select id from me) and b.user_id = p.id
          and private.can_view_item((select id from me), b.user_id, b.visibility)
          and (b.reveal_at is null or b.reveal_at <= now()))::int as same_events,
      exists (select 1 from group_members a join group_members b on b.group_id = a.group_id
        where a.user_id = (select id from me) and b.user_id = p.id) as same_group
    from profiles p
    where p.id <> (select id from me)
      and not exists (select 1 from follows f where f.follower_id = (select id from me) and f.followee_id = p.id)
      and not private.is_blocked((select id from me), p.id)
  )
  select coalesce(jsonb_agg(jsonb_build_object('profile', private.public_profile_json(to_jsonb(c)) - 'mutuals' - 'follows_me' - 'same_events' - 'same_group', 'reason',
      case when c.follows_me then 'Segue você'
           when c.same_group then 'Esteve num grupo com você'
           when c.mutuals > 0 then c.mutuals || case when c.mutuals = 1 then ' amigo em comum' else ' amigos em comum' end
           when c.same_events > 0 then 'Foi nos mesmos rolês'
           else 'Em alta no FOMO' end)
    order by (c.follows_me::int * 5 + c.same_group::int * 4 + c.mutuals * 3 + c.same_events * 2) desc, c.followers_count desc), '[]'::jsonb)
  from (select * from cand order by (follows_me::int * 5 + same_group::int * 4 + mutuals * 3 + same_events * 2) desc, followers_count desc
        limit least(greatest(coalesce(p_limit, 20), 1), 50)) c;
$function$;
