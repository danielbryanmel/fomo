-- Sincroniza o repositório com o que já está em produção (encontrado pelo scripts/schema-diff.mjs em 07/12/2026).
-- Em produção esta migração não muda comportamento nenhum; ela existe para o repositório recriar o banco real.
--
-- 1) As 7 políticas de Storage abaixo usam (select auth.uid()) em produção — avaliado uma vez por consulta,
--    não por linha (recomendação de performance do Supabase). O repositório ainda tinha auth.uid() direto.

alter policy "avatars_write_own" on storage.objects
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
alter policy "avatars_update_own" on storage.objects
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
alter policy "avatars_delete_own" on storage.objects
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

alter policy "post_media_upload_own" on storage.objects
  with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
alter policy "post_media_delete_own" on storage.objects
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
alter policy "post_media_read" on storage.objects
  using (
    bucket_id = 'post-media' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.post_media pm join public.posts p on p.id = pm.post_id
        where pm.storage_path = storage.objects.name
          and p.moderation_status = 'visible'
          and private.can_view_item((select auth.uid()), p.author_id, p.visibility)
      )
    )
  );

alter policy "event_covers_write_own" on storage.objects
  with check (bucket_id = 'event-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 2) add_place: em produção a função não tem a variável "mods" (declarada e nunca usada no arquivo
--    20261203000800_places.sql). Mesmo comportamento; só o texto passa a ser idêntico.
create or replace function public.add_place(
  p_name text, p_lat double precision, p_lng double precision, p_address text default null,
  p_kind text default null, p_neighborhood text default null, p_osm_ref text default null,
  p_my_lat double precision default null, p_my_lng double precision default null)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  k text := case when p_kind in ('bar', 'balada', 'samba', 'pub', 'casa_de_show', 'ponto') then p_kind else 'ponto' end;
  addr text := left(coalesce(nullif(btrim(p_address), ''), 'Endereço aproximado'), 240);
  vid uuid;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from profiles where id = uid) then raise exception 'profile_required' using errcode = '42501'; end if;
  if char_length(nm) < 2 or char_length(nm) > 120 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  -- quem adiciona precisa estar perto (até ~600 m) do lugar: evita encher o mapa de longe
  if p_my_lat is null or p_my_lng is null or private.km(p_my_lat, p_my_lng, p_lat, p_lng) > 0.6 then
    raise exception 'too_far' using errcode = '22023';
  end if;

  -- já existe? (mesmo lugar do OSM, ou mesmo nome bem perto)
  select id into vid from venues
  where is_active and ((p_osm_ref is not null and osm_ref = p_osm_ref)
    or (lower(unaccent_text(name)) = lower(unaccent_text(nm)) and private.km(latitude, longitude, p_lat, p_lng) < 0.08))
  limit 1;
  if vid is not null then return vid; end if;

  if (select count(*) from venues where created_by = uid and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  insert into venues (name, kind, category_id, neighborhood, address, latitude, longitude, geo_precision, created_by, source, osm_ref)
  values (nm, k,
          (select id from event_categories where slug = case k when 'balada' then 'festas' when 'samba' then 'festas' when 'casa_de_show' then 'shows' else 'bares' end),
          left(nullif(btrim(p_neighborhood), ''), 80), addr, p_lat, p_lng,
          case when p_osm_ref is not null then 'numero' else 'rua' end, uid, 'comunidade', p_osm_ref)
  on conflict (name, address) do update set is_active = true
  returning id into vid;

  -- avisa a moderação (pode tirar do ar se for bobagem)
  insert into notifications (user_id, type, actor_id, entity_type, entity_id)
  select p.id, 'moderation', uid, 'venue', vid from profiles p where p.is_moderator and p.id <> uid and not coalesce(p.is_demo, false);
  return vid;
end $$;
revoke execute on function public.add_place(text, double precision, double precision, text, text, text, text, double precision, double precision) from public, anon;
grant execute on function public.add_place(text, double precision, double precision, text, text, text, text, double precision, double precision) to authenticated;
