-- Rodada "aplica tudo": regra única de check-in (Amigos), cutucada vendo check-ins de amigos,
-- "quem tá indo", pedido de relato ao vivo, peso de quem tem status no relato, avisos de nível e selo,
-- vitrine do Hall e retrospectiva do ano.

-- 1) Uma regra só: "Amigos" = vocês se seguem. O padrão antigo "seguidores" vira "amigos" (mais privado).
alter table public.profiles alter column default_checkin_visibility set default 'friends';
update public.profiles set default_checkin_visibility = 'friends' where default_checkin_visibility = 'followers';

-- 2) Cutucada: check-in "só amigos" também conta no "seus amigos já estão no rolê"
create or replace function public.enqueue_nudges()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_dow int := extract(isodow from (now() at time zone 'America/Sao_Paulo'));
  n int; r record; f record; g record; c record; m record; v_n int := 0;
begin
  select count(*) into n from events e
  where e.status = 'approved' and not coalesce(e.is_demo, false)
    and e.starts_at <= now() + interval '4 hours' and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now();
  if n = 0 then return 0; end if;
  for r in
    select p.id, p.pronoun, coalesce(up.pref_categories, '{}') pref_categories, coalesce(up.pref_styles, '{}') pref_styles,
      case when up.push_nearby then up.near_lat end near_lat, case when up.push_nearby then up.near_lng end near_lng
    from profiles p left join user_prefs up on up.user_id = p.id
    where p.push_nudges and not coalesce(p.is_demo, false)
      and exists (select 1 from push_subscriptions s where s.user_id = p.id)
      and not exists (select 1 from check_ins ci where ci.user_id = p.id and ci.created_at > now() - interval '8 hours')
      and not exists (select 1 from push_queue q where q.user_id = p.id and q.tag = 'nudge' and q.created_at > now() - interval '20 hours')
  loop
    -- (1) amigos com check-in visível nas últimas 3 h
    select min(pr.username) as fname, count(distinct ci.user_id)::int as k into f
    from follows fo join check_ins ci on ci.user_id = fo.followee_id join profiles pr on pr.id = ci.user_id
    where fo.follower_id = r.id and fo.status = 'accepted'
      and (ci.visibility in ('public', 'followers')
           or (ci.visibility = 'friends' and exists (select 1 from follows back where back.follower_id = ci.user_id and back.followee_id = r.id and back.status = 'accepted')))
      and (ci.reveal_at is null or ci.reveal_at <= now())
      and ci.created_at > now() - interval '3 hours';
    if f.k > 0 then
      insert into push_queue (user_id, title, body, url, tag, image) values (r.id, 'Alerta de FOMO',
        '@' || f.fname || case when f.k > 1 then ' e mais ' || (f.k - 1) || case when f.k = 2 then ' amigo' else ' amigos' end else '' end
          || ' já ' || case when f.k > 1 then 'estão' else 'está' end || ' no rolê. E você?', '/', 'nudge', '/push/alerta.png');
      v_n := v_n + 1; continue;
    end if;
    -- (2) rolê do gosto da pessoa, acontecendo ou começando em até 2 h (o mais perto primeiro, se ela permitiu)
    if cardinality(r.pref_categories) + cardinality(r.pref_styles) > 0 then
      select e.id, e.title, e.venue_name,
        case when r.near_lat is not null then private.km(r.near_lat, r.near_lng, e.latitude, e.longitude) end as dist
      into m
      from events e join event_categories ec on ec.id = e.category_id
      where e.status = 'approved' and not coalesce(e.is_demo, false)
        and e.starts_at <= now() + interval '2 hours' and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now()
        and private.matches_prefs(r.pref_categories, r.pref_styles, ec.slug, e.title || ' ' || coalesce(e.description, ''))
      order by (r.near_lat is null), private.km(coalesce(r.near_lat, e.latitude), coalesce(r.near_lng, e.longitude), e.latitude, e.longitude), e.starts_at
      limit 1;
      if m.id is not null then
        insert into push_queue (user_id, title, body, url, tag, image) values (r.id,
          'Tem rolê do seu jeito hoje',
          left(m.title || coalesce(' · ' || m.venue_name, '') || case when m.dist is not null and m.dist < 15 then ' · a ' || replace(round(m.dist::numeric, 1)::text, '.', ',') || ' km' else '' end || '. Bora?', 240),
          '/event/' || m.id, 'nudge', '/push/bora.png');
        v_n := v_n + 1; continue;
      end if;
    end if;
    -- (3) grupo de um rolê de hoje em que a pessoa topou/talvez
    select gr.id, gr.name into g from group_members gm join groups gr on gr.id = gm.group_id join events e on e.id = gr.event_id
    where gm.user_id = r.id and gm.status in ('going', 'maybe')
      and e.starts_at between now() - interval '2 hours' and now() + interval '8 hours'
    order by e.starts_at limit 1;
    if g.id is not null and random() < 0.6 then
      insert into push_queue (user_id, title, body, url, tag, image) values (r.id,
        'Seu grupo tá esperando alguém tomar a iniciativa…', left('Que tal você? Chama a galera do "' || g.name || '".', 240),
        '/group/' || g.id, 'nudge', '/push/bora.png');
      v_n := v_n + 1; continue;
    end if;
    -- (4) catálogo: do dia ou de qualquer dia, do público certo, sem repetir os últimos 3
    select pc.* into c from push_copy pc
    where pc.active and (pc.dow is null or pc.dow = v_dow)
      and (pc.audience = 'all' or pc.audience = r.pronoun or (pc.audience = 'unset' and r.pronoun is null))
      and pc.id not in (select q.copy_id from push_queue q where q.user_id = r.id and q.copy_id is not null order by q.id desc limit 3)
    order by random() limit 1;
    if c.id is null then continue; end if;
    insert into push_queue (user_id, title, body, url, tag, image, copy_id)
    values (r.id, c.title, left(replace(c.body, '{n}', n::text), 240), '/', 'nudge', c.image, c.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function public.enqueue_nudges() from public, anon, authenticated;

-- 3) Quem tá indo: pessoas que você segue que responderam "Eu vou" num convite deste rolê (+ total)
create or replace function public.event_going(p_event uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total', (select count(*) from invite_answers a where a.event_id = p_event and a.going),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'displayName', p.display_name, 'avatarUrl', p.avatar_url) order by a.answered_at desc)
      from invite_answers a join profiles p on p.id = a.user_id
      join follows f on f.followee_id = a.user_id and f.follower_id = (select auth.uid()) and f.status = 'accepted'
      where a.event_id = p_event and a.going
        and not exists (select 1 from blocks b where (b.blocker_id = a.user_id and b.blocked_id = (select auth.uid())) or (b.blocker_id = (select auth.uid()) and b.blocked_id = a.user_id))), '[]'::jsonb));
$$;
revoke execute on function public.event_going(uuid) from public, anon;
grant execute on function public.event_going(uuid) to authenticated;

-- 4) Lotação: relato de quem tem status pesa mais (nível e credibilidade), sem passar de 3x um novato
create or replace function public.live_status(p_event_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with cfg as (select * from live_config limit 1),
  recent as (
    select r.*, least(3.0, 1 + (coalesce(p.level, 1) - 1) * 0.2 + coalesce(p.credibility_score, 0) / 100.0) as w
    from live_reports r left join profiles p on p.id = r.user_id, cfg
    where r.event_id = p_event_id and r.created_at >= now() - make_interval(mins => cfg.report_ttl_min)
  ),
  agg as (
    select count(*) as n, max(created_at) as last_at,
      round(sum(crowd * w) / nullif(sum(w), 0))::int as crowd_weighted,
      mode() within group (order by vibe) as vibe,
      mode() within group (order by music) filter (where music is not null) as music,
      mode() within group (order by queue) as queue
    from recent
  )
  select jsonb_build_object(
    'eventId', p_event_id,
    'reportsCount', agg.n,
    'lastReportAt', agg.last_at,
    'crowd', case when agg.n >= cfg.min_reports_to_show then greatest(1, least(4, agg.crowd_weighted)) end,
    'vibe', case when agg.n >= cfg.min_reports_to_show then agg.vibe end,
    'music', case when agg.n >= cfg.min_reports_to_show then agg.music end,
    'queue', case when agg.n >= cfg.min_reports_to_show then agg.queue end,
    'timeline', coalesce((
      select jsonb_agg(jsonb_build_object('hour', to_char(h, 'HH24') || 'h', 'crowd', c) order by h)
      from (
        select date_trunc('hour', r.created_at at time zone 'America/Sao_Paulo') as h,
               round(avg(r.crowd))::int as c
        from live_reports r
        where r.event_id = p_event_id and r.created_at >= now() - interval '12 hours'
        group by 1
      ) t
    ), '[]'::jsonb)
  )
  from agg, cfg;
$$;

-- 5) Avisos: subiu de nível, ganhou selo, e "como tá aí?" para quem fez check-in
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'follow', 'follow_request', 'follow_accepted', 'like', 'comment', 'achievement', 'event_approved', 'moderation',
  'message', 'group_invite', 'group_response', 'event_reminder', 'group_poll', 'arrived_home', 'story_like',
  'night_recap', 'invite_going', 'invite_declined', 'level_up', 'honor', 'live_ask'));

create or replace function private.notify_level_up()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.level > old.level and new.level >= 2 and not coalesce(new.is_demo, false) then
    insert into notifications (user_id, type, entity_type) values (new.id, 'level_up', 'level');
  end if;
  return new;
end $$;
drop trigger if exists profiles_level_up on public.profiles;
create trigger profiles_level_up after update of level on public.profiles for each row execute function private.notify_level_up();

create or replace function private.notify_honor()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, type, entity_type, entity_id) values (new.user_id, 'honor', 'honor', new.id);
  return new;
end $$;
drop trigger if exists profile_honors_notify on public.profile_honors;
create trigger profile_honors_notify after insert on public.profile_honors for each row execute function private.notify_honor();

-- "Como tá aí?": 40 a 75 min depois do check-in, se a pessoa ainda não relatou. Uma vez por noite.
create or replace function private.enqueue_live_asks()
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into notifications (user_id, type, entity_type, entity_id)
  select distinct on (c.user_id) c.user_id, 'live_ask', 'event', c.event_id
  from check_ins c join events e on e.id = c.event_id join profiles p on p.id = c.user_id
  where c.created_at between now() - interval '75 minutes' and now() - interval '40 minutes'
    and e.status = 'approved' and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now()
    and not coalesce(p.is_demo, false)
    and not exists (select 1 from live_reports r where r.user_id = c.user_id and r.event_id = c.event_id and r.created_at > c.created_at - interval '30 minutes')
    and not exists (select 1 from notifications x where x.user_id = c.user_id and x.type = 'live_ask' and x.created_at > now() - interval '10 hours')
  order by c.user_id, c.created_at desc;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function private.enqueue_live_asks(), private.notify_level_up(), private.notify_honor() from public, anon, authenticated;

create or replace function private.enqueue_push_from_notification()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text; t text; b text; u text := '/notifications'; img text; gname text; lname text; hlabel text;
begin
  if not exists (select 1 from push_subscriptions where user_id = new.user_id) then return new; end if;
  select '@' || username into who from profiles where id = new.actor_id;
  who := coalesce(who, 'Alguém');
  if new.entity_type = 'group' and new.entity_id is not null then
    select name into gname from groups where id = new.entity_id;
  end if;
  case new.type
    when 'message' then t := who; b := 'Te mandou uma mensagem. Abre aí.'; u := '/messages';
    when 'follow' then t := who || ' começou a te seguir'; b := 'Agora vocês podem combinar o próximo rolê.';
    when 'follow_request' then t := who || ' quer te seguir'; b := 'Aceita? Quanto mais gente, melhor o rolê.';
    when 'follow_accepted' then t := who || ' aceitou seu pedido'; b := 'Agora vocês acompanham os rolês um do outro.';
    when 'like' then t := who || ' curtiu sua publicação'; b := 'Tá fazendo sucesso por aí.';
    when 'comment' then t := who || ' comentou'; b := 'Tem comentário novo na sua publicação.';
    when 'story_like' then t := who || ' curtiu seu story'; b := 'Seu rolê tá rendendo.';
    when 'group_invite' then
      t := who || ' lembrou de você'; img := '/push/bora.png';
      b := 'Dessa vez não é cobrança: é convite' || coalesce(' pro "' || gname || '"', ' pra um rolê') || '. Bora?';
    when 'invite_going' then t := who || ' vai no rolê'; b := 'Respondeu seu convite: tá dentro. Bora combinar?'; img := '/push/bora.png';
    when 'invite_declined' then t := who || ' não vai dessa vez'; b := 'Respondeu seu convite. Fica pra próxima.';
    when 'group_response' then t := coalesce(gname, 'Seu grupo'); b := who || ' respondeu ao convite.';
    when 'group_poll' then t := coalesce(gname, 'Enquete no grupo'); b := who || ' abriu uma enquete. Seu voto decide.';
    when 'arrived_home' then t := who || ' chegou bem'; b := 'Avisou que já está em casa.';
    when 'event_reminder' then t := 'Falta pouco'; b := 'Seu rolê começa em menos de 2 h. Bora se arrumar?'; img := '/push/falta-pouco.png';
    when 'night_recap' then t := 'Sua noite tá pronta'; b := 'O resumo do rolê de ontem saiu. Vem ver (e postar).'; img := '/push/sua-noite.png';
    when 'event_approved' then t := 'Tá no mapa'; b := 'O rolê que você sugeriu foi aprovado.';
    when 'achievement' then t := 'Conquista desbloqueada'; b := 'Tem selo novo no seu perfil.';
    when 'level_up' then
      select ld.name into lname from profiles p join level_definitions ld on ld.level = p.level where p.id = new.user_id;
      t := 'Você subiu de nível'; b := 'Agora você é ' || coalesce(lname, 'mais respeitado no rolê') || '. Pouca gente chega aqui.'; u := '/reputation'; img := '/push/sua-noite.png';
    when 'honor' then
      select label into hlabel from profile_honors where id = new.entity_id;
      t := 'Selo novo no seu perfil'; b := coalesce(hlabel, 'Você ganhou um selo') || '. Todo mundo que abrir seu perfil vai ver.'; u := '/profile';
    when 'live_ask' then t := 'Como tá aí?'; b := 'Conta a lotação em 3 toques e ajuda a galera a decidir.';
    else t := 'FOMO'; b := 'Tem novidade pra você.';
  end case;
  if new.entity_type = 'event' and new.entity_id is not null then u := '/event/' || new.entity_id; end if;
  if new.type = 'live_ask' and new.entity_id is not null then u := '/report/' || new.entity_id; img := '/push/alerta.png'; end if;
  if new.entity_type = 'group' and new.entity_id is not null then u := '/group/' || new.entity_id; end if;
  insert into push_queue (user_id, title, body, url, tag, image) values (new.user_id, left(t, 120), left(b, 240), u, new.type, img);
  return new;
end $$;

-- 6) Vitrine do Hall: o top 3 do ano (para destaque na busca de pessoas)
create or replace function public.hall_showcase()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x) filter (where (x->>'rank')::int <= 3), '[]'::jsonb) from jsonb_array_elements(public.hall_of_fame(null)) x;
$$;
revoke execute on function public.hall_showcase() from public;
grant execute on function public.hall_showcase() to anon, authenticated;

-- 7) Retrospectiva do ano (só os seus números)
create or replace function public.my_year(p_year int default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := (select auth.uid()); yr int; a timestamptz; b timestamptz; pos int;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  yr := coalesce(p_year, extract(year from now() at time zone 'America/Sao_Paulo')::int);
  a := make_timestamptz(yr, 1, 1, 0, 0, 0, 'America/Sao_Paulo'); b := make_timestamptz(yr + 1, 1, 1, 0, 0, 0, 'America/Sao_Paulo');
  select (x->>'rank')::int into pos from jsonb_array_elements(public.hall_of_fame(yr)) x where (x->>'id')::uuid = uid;
  return jsonb_build_object(
    'year', yr,
    'checkins', (select count(*) from check_ins where user_id = uid and created_at >= a and created_at < b),
    'nights', (select count(distinct ((created_at at time zone 'America/Sao_Paulo') - interval '6 hours')::date) from check_ins where user_id = uid and created_at >= a and created_at < b),
    'places', (select count(distinct coalesce(e.venue_id::text, lower(e.venue_name), e.id::text)) from check_ins c join events e on e.id = c.event_id where c.user_id = uid and c.created_at >= a and c.created_at < b),
    'posts', (select count(*) from posts where author_id = uid and created_at >= a and created_at < b),
    'stories', (select count(*) from stories where author_id = uid and created_at >= a and created_at < b),
    'reports', (select count(*) from live_reports where user_id = uid and created_at >= a and created_at < b),
    'xp', (select coalesce(sum(amount), 0) from user_xp_transactions where user_id = uid and status = 'granted' and created_at >= a and created_at < b),
    'level', (select level from profiles where id = uid),
    'hallRank', pos,
    'topPlace', (select coalesce(e.venue_name, e.title) from check_ins c join events e on e.id = c.event_id where c.user_id = uid and c.created_at >= a and c.created_at < b
                 group by coalesce(e.venue_name, e.title) order by count(*) desc limit 1),
    'topMonth', (select to_char(date_trunc('month', created_at at time zone 'America/Sao_Paulo'), 'MM') from check_ins where user_id = uid and created_at >= a and created_at < b
                 group by 1 order by count(*) desc limit 1));
end $$;
revoke execute on function public.my_year(int) from public, anon;
grant execute on function public.my_year(int) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job where jobname = 'fomo_live_ask';
    perform cron.schedule('fomo_live_ask', '*/10 * * * *', 'select private.enqueue_live_asks();');
  end if;
end $$;
