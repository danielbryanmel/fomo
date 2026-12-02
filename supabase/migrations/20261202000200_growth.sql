-- Crescimento da fase de testes:
-- 1) Níveis bem mais difíceis + teto semanal de XP (ninguém chega ao topo farmando).
-- 2) Convite de amigo: quem chamou ganha XP quando o amigo de fato usa o app (primeiro check-in ou post com foto).
-- 3) Ranking da noite (top 3 de ontem) e pontos com fundadores no mapa — só contagens, nunca quem.

-- 1) ------------------------------------------------------------ níveis
-- Ritmo de referência: quem sai 2 noites por semana faz ~100–150 XP/semana.
-- Saideiro em ~1–2 semanas · Rato do Rolê ~1–2 meses · Explorador ~4 meses · Lenda da Madrugada ~9 meses
-- · Insider ~1,5 ano · Lenda do FOMO: 1 ano no TETO semanal (400), uns 3 anos de uso normal.
update public.level_definitions set min_xp = 20000 where level = 7;
update public.level_definitions set min_xp = 10000 where level = 6;
update public.level_definitions set min_xp = 4500 where level = 5;
update public.level_definitions set min_xp = 1800 where level = 4;
update public.level_definitions set min_xp = 600 where level = 3;
update public.level_definitions set min_xp = 150 where level = 2;
update public.profiles set level = public.level_for_xp(xp);

create or replace function public.award_xp(p_user uuid, p_rule text, p_source_type text, p_source_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  r xp_rules;
  today_count int;
  last_at timestamptz;
  week_sum int;
begin
  select * into r from xp_rules where key = p_rule and active;
  if not found or r.amount = 0 then return 0; end if;

  select count(*), max(created_at) into today_count, last_at
  from user_xp_transactions
  where user_id = p_user and rule_key = p_rule and status <> 'reverted'
    and created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';

  if today_count >= r.daily_cap then return 0; end if;
  if last_at is not null and r.cooldown_seconds > 0 and now() - last_at < make_interval(secs => r.cooldown_seconds) then return 0; end if;

  -- teto semanal: no máximo 400 XP em 7 dias, somando tudo
  select coalesce(sum(amount), 0) into week_sum from user_xp_transactions
  where user_id = p_user and status <> 'reverted' and amount > 0 and created_at > now() - interval '7 days';
  if week_sum + r.amount > 400 then return 0; end if;

  insert into user_xp_transactions (user_id, rule_key, amount, source_type, source_id, status)
  values (p_user, p_rule, r.amount, p_source_type, p_source_id, case when r.requires_review then 'pending' else 'granted' end)
  on conflict (user_id, rule_key, source_id) do nothing;
  if not found then return 0; end if;
  return r.amount;
end $$;
revoke execute on function public.award_xp(uuid, text, text, uuid) from public, anon, authenticated;

-- 2) ------------------------------------------------------------ convite
alter table public.profiles add column if not exists invited_by uuid references public.profiles (id) on delete set null;
alter table public.profiles add column if not exists invite_rewarded boolean not null default false;

insert into public.xp_rules (key, description, amount, daily_cap, cooldown_seconds, requires_review) values
  ('invite_friend', 'Amigo que você chamou começou a usar o FOMO', 40, 2, 0, false)
on conflict (key) do update set description = excluded.description, amount = excluded.amount, daily_cap = excluded.daily_cap;

-- quem acabou de criar a conta diz quem chamou (uma vez, até 3 dias depois do cadastro)
create or replace function public.claim_invite(p_username text)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); me profiles; inviter uuid;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into me from profiles where id = uid;
  if not found or me.invited_by is not null or me.created_at < now() - interval '3 days' then return false; end if;
  select id into inviter from profiles where lower(username) = lower(trim(p_username)) and not coalesce(is_demo, false);
  if inviter is null or inviter = uid then return false; end if;
  update profiles set invited_by = inviter where id = uid;
  return true;
end $$;
revoke execute on function public.claim_invite(text) from public, anon;
grant execute on function public.claim_invite(text) to authenticated;

-- recompensa só quando o amigo usa de verdade: primeiro check-in ou primeiro post com foto
create or replace function private.reward_inviter(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare inv uuid;
begin
  update profiles set invite_rewarded = true
  where id = p_user and invited_by is not null and not invite_rewarded
  returning invited_by into inv;
  if inv is not null then perform award_xp(inv, 'invite_friend', 'profile', p_user); end if;
end $$;
create or replace function private.reward_inviter_checkin()
returns trigger language plpgsql security definer set search_path = public as $$
begin perform private.reward_inviter(new.user_id); return new; end $$;
create or replace function private.reward_inviter_post()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform private.reward_inviter((select author_id from posts where id = new.post_id));
  return new;
end $$;
drop trigger if exists check_ins_reward_inviter on public.check_ins;
create trigger check_ins_reward_inviter after insert on public.check_ins for each row execute function private.reward_inviter_checkin();
drop trigger if exists post_media_reward_inviter on public.post_media;
create trigger post_media_reward_inviter after insert on public.post_media for each row execute function private.reward_inviter_post();

-- 3) ------------------------------------------------------------ ranking e fundadores
-- Noite de ontem = de ontem 18h até hoje 6h (SP); antes das 6h, a noite anterior.
create or replace function public.night_ranking()
returns jsonb language sql stable security definer set search_path = public as $$
  with bounds as (
    select ((((now() at time zone 'America/Sao_Paulo') - interval '6 hours')::date - 1) + time '18:00') at time zone 'America/Sao_Paulo' as a
  ), w as (select a, a + interval '12 hours' as b from bounds),
  scored as (
    select e.id, e.title, e.venue_name, e.category_id,
      (select count(*) from check_ins c, w where c.event_id = e.id and c.created_at between w.a and w.b) as people,
      (select count(*) from live_reports r, w where r.event_id = e.id and r.created_at between w.a and w.b) as reports,
      (select max(r.crowd) from live_reports r, w where r.event_id = e.id and r.created_at between w.a and w.b) as peak
    from events e, w
    where e.status in ('approved', 'ended') and not coalesce(e.is_demo, false)
      and e.starts_at < w.b and coalesce(e.ends_at, e.starts_at + interval '6 hours') > w.a
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'title', title, 'venueName', venue_name,
      -- número exato só a partir de 3 pessoas (mesma regra do check-in)
      'people', case when people >= 3 then people else null end, 'peak', peak) order by people * 2 + reports desc, peak desc nulls last), '[]'::jsonb)
  from (select * from scored where people + reports > 0 order by people * 2 + reports desc, peak desc nulls last limit 3) t;
$$;
revoke execute on function public.night_ranking() from public;
grant execute on function public.night_ranking() to anon, authenticated;

-- rolês acontecendo agora com pelo menos um fundador presente (check-in revelado e não anônimo)
create or replace function public.founder_spots()
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct c.event_id), '{}')
  from check_ins c join profiles p on p.id = c.user_id
  join events e on e.id = c.event_id
  where c.created_at > now() - interval '8 hours'
    and c.visibility <> 'private' and (c.reveal_at is null or c.reveal_at <= now())
    and not coalesce(p.is_demo, false) and p.created_at < timestamptz '2027-02-01 00:00-03'
    and e.status = 'approved' and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now();
$$;
revoke execute on function public.founder_spots() from public;
grant execute on function public.founder_spots() to anon, authenticated;
