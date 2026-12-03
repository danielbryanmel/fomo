-- Convite de rolê (link /convite): "Eu vou" e "Não vou" agora contam para quem chamou (notificação + push)
-- e o estado fica visível no ingresso. Uma resposta por pessoa, convite e rolê (pode trocar).
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'follow', 'follow_request', 'follow_accepted', 'like', 'comment', 'achievement', 'event_approved', 'moderation',
  'message', 'group_invite', 'group_response', 'event_reminder', 'group_poll', 'arrived_home', 'story_like',
  'night_recap', 'invite_going', 'invite_declined'));

create table if not exists public.invite_answers (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  inviter_id uuid references public.profiles (id) on delete set null,
  going boolean not null,
  answered_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.invite_answers enable row level security;
revoke all on public.invite_answers from anon, authenticated;

-- responde ao convite: salva/remove o rolê em "Quero ir" e avisa quem chamou (só quando a resposta muda)
create or replace function public.answer_invite(p_event uuid, p_inviter text, p_going boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid()); inv uuid; prev boolean;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from events where id = p_event and status = 'approved') then raise exception 'not_found' using errcode = 'P0002'; end if;
  select id into inv from profiles where lower(username) = lower(trim(coalesce(p_inviter, ''))) and id <> uid and not coalesce(is_demo, false);
  select going into prev from invite_answers where event_id = p_event and user_id = uid;
  insert into invite_answers (event_id, user_id, inviter_id, going) values (p_event, uid, inv, p_going)
  on conflict (event_id, user_id) do update set going = excluded.going, inviter_id = coalesce(excluded.inviter_id, invite_answers.inviter_id), answered_at = now();
  if p_going then
    insert into saved_events (user_id, event_id) values (uid, p_event) on conflict do nothing;
  else
    delete from saved_events where user_id = uid and event_id = p_event;
  end if;
  if inv is not null and prev is distinct from p_going
     and not exists (select 1 from blocks b where (b.blocker_id = inv and b.blocked_id = uid) or (b.blocker_id = uid and b.blocked_id = inv)) then
    insert into notifications (user_id, type, actor_id, entity_type, entity_id)
    values (inv, case when p_going then 'invite_going' else 'invite_declined' end, uid, 'event', p_event);
  end if;
  return jsonb_build_object('going', p_going);
end $$;

create or replace function public.my_invite_answer(p_event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select going from invite_answers where event_id = p_event and user_id = (select auth.uid());
$$;
revoke execute on function public.answer_invite(uuid, text, boolean), public.my_invite_answer(uuid) from public, anon;
grant execute on function public.answer_invite(uuid, text, boolean), public.my_invite_answer(uuid) to authenticated;

create or replace function private.enqueue_push_from_notification()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text; t text; b text; u text := '/notifications'; img text; gname text;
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
    when 'achievement' then t := 'Conquista desbloqueada'; b := 'Você subiu de nível no rolê.';
    else t := 'FOMO'; b := 'Tem novidade pra você.';
  end case;
  if new.entity_type = 'event' and new.entity_id is not null then u := '/event/' || new.entity_id; end if;
  if new.entity_type = 'group' and new.entity_id is not null then u := '/group/' || new.entity_id; end if;
  insert into push_queue (user_id, title, body, url, tag, image) values (new.user_id, left(t, 120), left(b, 240), u, new.type, img);
  return new;
end $$;
