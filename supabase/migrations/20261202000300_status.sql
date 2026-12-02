-- Status no FOMO: os níveis altos não se compram com XP.
-- 1) Requisitos por nível: credibilidade + presença confirmada + avaliações + posts + lugares + tempo de conta.
--    Nível = o menor entre "nível pelo XP" e "nível pelos requisitos". Tudo calculado no servidor.
-- 2) Credibilidade recalculada toda madrugada (antes nunca rodava sozinha).
-- 3) Honrarias públicas: Hall da Fama anual (permanente), Rolê nº1 da noite (24h), Embaixador (5 amigos ativos).

-- 1) ------------------------------------------------------------ requisitos
create table if not exists public.level_requirements (
  level int primary key check (level between 1 and 7),
  min_credibility numeric(5, 2) not null default 0,
  min_verified_checkins int not null default 0,
  min_reviews int not null default 0,
  min_posts int not null default 0,
  min_places int not null default 0,
  min_account_days int not null default 0
);
alter table public.level_requirements enable row level security;
drop policy if exists level_requirements_read on public.level_requirements;
create policy level_requirements_read on public.level_requirements for select to anon, authenticated using (true);
revoke all on public.level_requirements from anon, authenticated;
grant select on public.level_requirements to anon, authenticated;

insert into public.level_requirements (level, min_credibility, min_verified_checkins, min_reviews, min_posts, min_places, min_account_days) values
  (4, 20, 8, 5, 5, 5, 0),
  (5, 40, 25, 15, 15, 10, 60),
  (6, 60, 60, 40, 40, 20, 180),
  (7, 80, 150, 100, 100, 50, 365)
on conflict (level) do update set min_credibility = excluded.min_credibility, min_verified_checkins = excluded.min_verified_checkins,
  min_reviews = excluded.min_reviews, min_posts = excluded.min_posts, min_places = excluded.min_places, min_account_days = excluded.min_account_days;

-- números que contam para o status (só conteúdo visível; presença só confirmada)
create or replace function private.status_counts(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'credibility', (select credibility_score from profiles where id = p_user),
    'verifiedCheckins', (select count(*) from check_ins where user_id = p_user and status = 'verified'),
    'reviews', (select count(*) from reviews where author_id = p_user and moderation_status = 'visible'),
    'posts', (select count(*) from posts where author_id = p_user and moderation_status = 'visible'),
    'places', (select count(distinct coalesce(e.venue_id::text, lower(e.venue_name), e.id::text))
               from check_ins c join events e on e.id = c.event_id where c.user_id = p_user and c.status = 'verified'),
    'accountDays', (select greatest(0, extract(day from now() - created_at))::int from profiles where id = p_user)
  );
$$;

create or replace function private.effective_level(p_user uuid, p_xp int)
returns int language plpgsql stable security definer set search_path = public as $$
declare by_xp int := level_for_xp(p_xp); c jsonb; ok int := 1; r level_requirements;
begin
  if by_xp <= 3 then return by_xp; end if;
  c := private.status_counts(p_user);
  ok := 3;
  for r in select * from level_requirements where level <= by_xp order by level loop
    exit when (c->>'credibility')::numeric < r.min_credibility
      or (c->>'verifiedCheckins')::int < r.min_verified_checkins
      or (c->>'reviews')::int < r.min_reviews
      or (c->>'posts')::int < r.min_posts
      or (c->>'places')::int < r.min_places
      or (c->>'accountDays')::int < r.min_account_days;
    ok := r.level;
  end loop;
  return least(by_xp, ok);
end $$;

create or replace function public.xp_tx_sync()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  uid uuid := coalesce(new.user_id, old.user_id);
  total int;
begin
  select coalesce(sum(amount), 0) into total from user_xp_transactions where user_id = uid and status = 'granted';
  update profiles set xp = greatest(total, 0), level = private.effective_level(uid, greatest(total, 0)) where id = uid;
  return null;
end $$;

-- 2) ------------------------------------------------------------ credibilidade toda madrugada
create or replace function private.refresh_status()
returns int language plpgsql security definer set search_path = public as $$
declare u record; n int := 0;
begin
  for u in
    select p.id from profiles p
    where not coalesce(p.is_demo, false) and (
      p.updated_at > now() - interval '60 days'
      or exists (select 1 from check_ins c where c.user_id = p.id and c.created_at > now() - interval '60 days')
      or exists (select 1 from posts x where x.author_id = p.id and x.created_at > now() - interval '60 days')
      or exists (select 1 from reviews r where r.author_id = p.id and r.created_at > now() - interval '60 days'))
  loop
    perform recompute_credibility(u.id);
    update profiles set level = private.effective_level(id, xp) where id = u.id;
    n := n + 1;
  end loop;
  -- selos de 24h vencidos saem
  delete from profile_honors where expires_at is not null and expires_at < now();
  return n;
end $$;

-- 3) ------------------------------------------------------------ honrarias
create table if not exists public.profile_honors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('hall_of_fame', 'night_top', 'ambassador')),
  year int,
  rank int,
  event_id uuid references public.events (id) on delete set null,
  label text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists profile_honors_once on public.profile_honors (user_id, kind, coalesce(year, 0), coalesce(event_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.profile_honors enable row level security;
-- leitura só pela função (respeita perfil privado); ninguém escreve pelo cliente
revoke all on public.profile_honors from anon, authenticated;

create or replace function public.profile_honors(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', h.kind, 'year', h.year, 'rank', h.rank, 'label', h.label, 'expiresAt', h.expires_at)
    order by case h.kind when 'hall_of_fame' then 0 when 'ambassador' then 1 else 2 end, h.year desc nulls last, h.rank), '[]'::jsonb)
  from profile_honors h join profiles p on p.id = h.user_id
  where h.user_id = p_user and (h.expires_at is null or h.expires_at > now())
    and (not p.is_private or p.id = (select auth.uid())
         or exists (select 1 from follows f where f.follower_id = (select auth.uid()) and f.followee_id = p.id and f.status = 'accepted'));
$$;
revoke execute on function public.profile_honors(uuid) from public;
grant execute on function public.profile_honors(uuid) to anon, authenticated;

-- Hall da Fama do ano: XP ganho no ano (horário de SP). Só perfis públicos, reais, com credibilidade ≥ 50.
create or replace function public.hall_of_fame(p_year int default null)
returns jsonb language sql stable security definer set search_path = public as $$
  with y as (select coalesce(p_year, extract(year from now() at time zone 'America/Sao_Paulo')::int) as yr),
  w as (select make_timestamptz(yr, 1, 1, 0, 0, 0, 'America/Sao_Paulo') a, make_timestamptz(yr + 1, 1, 1, 0, 0, 0, 'America/Sao_Paulo') b from y),
  pts as (
    select t.user_id, sum(t.amount)::int xp from user_xp_transactions t, w
    where t.status = 'granted' and t.created_at >= w.a and t.created_at < w.b group by t.user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank', rn, 'id', id, 'username', username, 'displayName', display_name,
      'avatarUrl', avatar_url, 'level', level, 'credibility', credibility_score, 'xp', xp) order by rn), '[]'::jsonb)
  from (
    select row_number() over (order by pts.xp desc, p.credibility_score desc, p.created_at) rn, p.id, p.username, p.display_name,
      p.avatar_url, p.level, p.credibility_score, pts.xp
    from pts join profiles p on p.id = pts.user_id
    where not p.is_private and not coalesce(p.is_demo, false) and p.credibility_score >= 50 and pts.xp > 0
    order by pts.xp desc, p.credibility_score desc, p.created_at limit 10
  ) t;
$$;
revoke execute on function public.hall_of_fame(int) from public;
grant execute on function public.hall_of_fame(int) to anon, authenticated;

-- 1º de janeiro: top 3 do ano anterior entram para sempre no Hall da Fama
create or replace function private.close_hall_year(p_year int)
returns int language plpgsql security definer set search_path = public as $$
declare it jsonb; n int := 0;
begin
  for it in select * from jsonb_array_elements(public.hall_of_fame(p_year)) loop
    exit when (it->>'rank')::int > 3;
    insert into profile_honors (user_id, kind, year, rank, label)
    values ((it->>'id')::uuid, 'hall_of_fame', p_year, (it->>'rank')::int, 'Hall da Fama ' || p_year || ' · ' || (it->>'rank') || 'º')
    on conflict do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;

-- 7h da manhã: quem fez check-in público no rolê nº1 da noite ganha o selo por 24h
create or replace function private.award_night_top()
returns int language plpgsql security definer set search_path = public as $$
declare top jsonb := public.night_ranking() -> 0; n int;
begin
  if top is null then return 0; end if;
  with w as (select ((((now() at time zone 'America/Sao_Paulo') - interval '6 hours')::date - 1) + time '18:00') at time zone 'America/Sao_Paulo' as a)
  insert into profile_honors (user_id, kind, event_id, label, expires_at)
  select distinct c.user_id, 'night_top', (top->>'id')::uuid, 'Tava no rolê nº1 da noite', now() + interval '24 hours'
  from check_ins c cross join w join profiles p on p.id = c.user_id
  where c.event_id = (top->>'id')::uuid and c.visibility = 'public' and not coalesce(p.is_demo, false)
    and c.created_at between w.a and w.a + interval '12 hours'
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Embaixador: 5 amigos que entraram pelo seu convite e usam de verdade
create or replace function private.reward_inviter(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare inv uuid; active int;
begin
  update profiles set invite_rewarded = true
  where id = p_user and invited_by is not null and not invite_rewarded
  returning invited_by into inv;
  if inv is null then return; end if;
  perform award_xp(inv, 'invite_friend', 'profile', p_user);
  select count(*) into active from profiles where invited_by = inv and invite_rewarded;
  if active >= 5 then
    insert into profile_honors (user_id, kind, label) values (inv, 'ambassador', 'Embaixador do FOMO') on conflict do nothing;
  end if;
end $$;

-- seus convites (para a tela "Chamar amigos")
create or replace function public.my_invite_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'joined', count(*),
    'active', count(*) filter (where invite_rewarded),
    'goal', 5)
  from profiles where invited_by = (select auth.uid());
$$;
revoke execute on function public.my_invite_stats() from public, anon;
grant execute on function public.my_invite_stats() to authenticated;

-- seu caminho até o próximo nível (números reais + o que falta)
create or replace function public.my_status()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := (select auth.uid()); me profiles; nxt int; r level_requirements; xp_need int;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into me from profiles where id = uid;
  nxt := least(me.level + 1, 7);
  select * into r from level_requirements where level = nxt;
  select min_xp into xp_need from level_definitions where level = nxt;
  return jsonb_build_object(
    'level', me.level, 'xp', me.xp, 'nextLevel', case when me.level >= 7 then null else nxt end,
    'counts', private.status_counts(uid),
    'need', jsonb_build_object('xp', xp_need,
      'credibility', coalesce(r.min_credibility, 0), 'verifiedCheckins', coalesce(r.min_verified_checkins, 0),
      'reviews', coalesce(r.min_reviews, 0), 'posts', coalesce(r.min_posts, 0),
      'places', coalesce(r.min_places, 0), 'accountDays', coalesce(r.min_account_days, 0)));
end $$;
revoke execute on function public.my_status() from public, anon;
grant execute on function public.my_status() to authenticated;

-- funções internas: nunca pelo cliente
revoke execute on function private.status_counts(uuid), private.effective_level(uuid, int), private.refresh_status(),
  private.close_hall_year(int), private.award_night_top(), private.reward_inviter(uuid) from public, anon, authenticated;

-- agenda (pg_cron; só se existir)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job where jobname in ('fomo_refresh_status', 'fomo_night_top', 'fomo_close_hall');
    perform cron.schedule('fomo_refresh_status', '20 8 * * *', 'select private.refresh_status();');   -- 5h20 SP
    perform cron.schedule('fomo_night_top', '0 10 * * *', 'select private.award_night_top();');        -- 7h SP
    perform cron.schedule('fomo_close_hall', '5 3 1 1 *', $c$select private.close_hall_year(extract(year from now() at time zone 'America/Sao_Paulo')::int - 1);$c$); -- 1º/jan 0h05 SP
  end if;
end $$;
