-- Memórias e Destaques.
-- 1) Os stories já ficam guardados depois das 24 h (só o autor vê): o app passa a mostrá-los em "Memórias".
-- 2) Destaques: coleções de stories fixadas no perfil. Cada story continua com a própria visibilidade
--    (um story "só amigos" num destaque só aparece para amigos), mas não expira para quem pode vê-lo.

create table if not exists public.story_highlights (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 30),
  cover_story_id uuid references public.stories (id) on delete set null,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists story_highlights_owner_idx on public.story_highlights (owner_id, position);

create table if not exists public.story_highlight_items (
  highlight_id uuid not null references public.story_highlights (id) on delete cascade,
  story_id uuid not null references public.stories (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (highlight_id, story_id)
);
create index if not exists story_highlight_items_story_idx on public.story_highlight_items (story_id);

alter table public.story_highlights enable row level security;
alter table public.story_highlight_items enable row level security;

-- quem pode ver o perfil vê a lista de destaques; os stories dentro seguem a regra de cada um
drop policy if exists story_highlights_select on public.story_highlights;
create policy story_highlights_select on public.story_highlights for select to authenticated
  using (owner_id = (select auth.uid()) or coalesce(private.can_view_item((select auth.uid()), owner_id, 'public'), false));
drop policy if exists story_highlight_items_select on public.story_highlight_items;
create policy story_highlight_items_select on public.story_highlight_items for select to authenticated
  using (exists (select 1 from public.story_highlights h where h.id = highlight_id));
revoke insert, update, delete on public.story_highlights, public.story_highlight_items from anon, authenticated;
grant select on public.story_highlights, public.story_highlight_items to authenticated;

-- um story num destaque não expira para quem pode vê-lo
create or replace function private.can_view_story(p_author uuid, p_visibility text, p_expires timestamptz)
returns boolean language sql stable security definer set search_path = public, private as $$
  select coalesce(p_author = auth.uid() or (p_expires > now() and private.can_view_item(auth.uid(), p_author, p_visibility)), false);
$$;
create or replace function private.can_view_story_row(p_id uuid, p_author uuid, p_visibility text, p_expires timestamptz)
returns boolean language sql stable security definer set search_path = public, private as $$
  select coalesce(p_author = auth.uid()
    or (private.can_view_item(auth.uid(), p_author, p_visibility)
        and (p_expires > now() or exists (select 1 from story_highlight_items i where i.story_id = p_id))), false);
$$;
revoke execute on function private.can_view_story_row(uuid, uuid, text, timestamptz) from public;
grant execute on function private.can_view_story_row(uuid, uuid, text, timestamptz) to authenticated;

drop policy if exists stories_select on public.stories;
create policy stories_select on public.stories for select to authenticated
  using (private.can_view_story_row(id, author_id, visibility, expires_at));
drop policy if exists story_media_read on storage.objects;
create policy story_media_read on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and exists (
    select 1 from public.stories s where s.storage_path = storage.objects.name
      and private.can_view_story_row(s.id, s.author_id, s.visibility, s.expires_at)));

create or replace function public.view_story(p_story uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare s stories;
begin
  select * into s from stories where id = p_story;
  if not found or not private.can_view_story_row(s.id, s.author_id, s.visibility, s.expires_at) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if s.author_id <> auth.uid() then
    insert into story_views (story_id, viewer_id) values (p_story, auth.uid()) on conflict do nothing;
  end if;
end $$;

-- cria um destaque com os stories escolhidos (só os seus)
create or replace function public.save_highlight(p_id uuid, p_title text, p_story_ids uuid[], p_cover uuid default null)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare uid uuid := auth.uid(); hid uuid := p_id; t text := nullif(trim(p_title), '');
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if t is null or char_length(t) > 30 then raise exception 'invalid_title' using errcode = '22023'; end if;
  if coalesce(array_length(p_story_ids, 1), 0) = 0 or array_length(p_story_ids, 1) > 100 then
    raise exception 'invalid_stories' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_story_ids) x where not exists (select 1 from stories s where s.id = x and s.author_id = uid)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if hid is null then
    if (select count(*) from story_highlights where owner_id = uid) >= 50 then raise exception 'rate_limited' using errcode = '54000'; end if;
    insert into story_highlights (owner_id, title, position)
    values (uid, t, coalesce((select max(position) + 1 from story_highlights where owner_id = uid), 0))
    returning id into hid;
  else
    update story_highlights set title = t where id = hid and owner_id = uid;
    if not found then raise exception 'forbidden' using errcode = '42501'; end if;
    delete from story_highlight_items where highlight_id = hid and story_id <> all (p_story_ids);
  end if;
  insert into story_highlight_items (highlight_id, story_id) select hid, x from unnest(p_story_ids) x on conflict do nothing;
  update story_highlights set cover_story_id = case when p_cover = any (p_story_ids) then p_cover else p_story_ids[1] end where id = hid;
  return hid;
end $$;

create or replace function public.delete_highlight(p_id uuid)
returns void language sql security definer set search_path = public as $$
  delete from story_highlights where id = p_id and owner_id = auth.uid();
$$;

revoke execute on function public.save_highlight(uuid, text, uuid[], uuid) from public, anon;
revoke execute on function public.delete_highlight(uuid) from public, anon;
grant execute on function public.save_highlight(uuid, text, uuid[], uuid) to authenticated;
grant execute on function public.delete_highlight(uuid) to authenticated;
