-- "Tô aqui e não tem no mapa": qualquer pessoa adiciona o lugar onde está, na hora.
-- O app sugere o nome/endereço a partir do mapa aberto (OpenStreetMap); o servidor valida,
-- evita duplicado (mesmo lugar do OSM, ou mesmo nome a até ~80 m) e limita 10 lugares novos por dia.
-- A moderação é avisada e pode tirar do ar (is_active = false).

alter table public.venues add column if not exists created_by uuid references public.profiles (id) on delete set null;
alter table public.venues add column if not exists source text not null default 'curadoria' check (source in ('curadoria', 'comunidade'));
alter table public.venues add column if not exists osm_ref text;
create unique index if not exists venues_osm_ref_uidx on public.venues (osm_ref) where osm_ref is not null;

-- sem a extensão unaccent: comparação simples de acentos comuns
create or replace function public.unaccent_text(t text)
returns text language sql immutable as $$
  select translate(coalesce(t, ''), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC');
$$;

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
  mods uuid;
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

-- moderação tira um lugar do ar
create or replace function public.moderate_venue(p_venue uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  if not private.is_moderator() then raise exception 'forbidden' using errcode = '42501'; end if;
  update venues set is_active = p_active where id = p_venue;
end $$;
revoke execute on function public.moderate_venue(uuid, boolean) from public, anon;
grant execute on function public.moderate_venue(uuid, boolean) to authenticated;

-- sugestão de rolê nova: a moderação recebe aviso
create or replace function private.notify_pending_event()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending' then
    insert into notifications (user_id, type, actor_id, entity_type, entity_id)
    select p.id, 'moderation', new.created_by, 'event', new.id from profiles p
    where p.is_moderator and p.id <> coalesce(new.created_by, '00000000-0000-0000-0000-000000000000'::uuid) and not coalesce(p.is_demo, false);
  end if;
  return new;
end $$;
drop trigger if exists events_notify_pending on public.events;
create trigger events_notify_pending after insert on public.events for each row execute function private.notify_pending_event();
revoke execute on function private.notify_pending_event() from public, anon, authenticated;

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
    when 'moderation' then
      if new.entity_type = 'venue' then t := 'Lugar novo no mapa'; b := who || ' adicionou um lugar. Dá uma olhada se está certo.'; u := '/venue/' || new.entity_id;
      elsif new.entity_type = 'event' then t := 'Sugestão de rolê'; b := who || ' sugeriu um rolê. Aprova ou recusa na fila.'; u := '/moderation';
      else t := 'Moderação'; b := 'Tem algo para revisar.'; end if;
    when 'live_ask' then t := 'Como tá aí?'; b := 'Conta a lotação em 3 toques e ajuda a galera a decidir.';
    else t := 'FOMO'; b := 'Tem novidade pra você.';
  end case;
  if new.entity_type = 'event' and new.entity_id is not null and new.type <> 'moderation' then u := '/event/' || new.entity_id; end if;
  if new.type = 'live_ask' and new.entity_id is not null then u := '/report/' || new.entity_id; img := '/push/alerta.png'; end if;
  if new.entity_type = 'group' and new.entity_id is not null then u := '/group/' || new.entity_id; end if;
  insert into push_queue (user_id, title, body, url, tag, image) values (new.user_id, left(t, 120), left(b, 240), u, new.type, img);
  return new;
end $$;

