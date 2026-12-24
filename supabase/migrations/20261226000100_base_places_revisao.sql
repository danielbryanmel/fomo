-- B3 · Revisão da base importada. Aplicada só no fomo-dev (24/12/2026, autorizada pelo dono). PENDENTE em produção.
-- Depende de 20261224000100_base_places (também pendente em produção).
-- O que faz:
--  1. colunas para revisão: região aproximada, etiquetas sugeridas, quem revisou, quando e por quê;
--  2. estado novo 'approved' (conferido por gente, ainda NÃO é lugar ativo do mapa: promover a venue é outra etapa);
--  3. fila de revisão e resumo só para moderadores (por região, tipo e estado);
--  4. decisão de moderador (aprovar, rejeitar, voltar a candidato), registrada.
-- Nada muda em public.venues. Rollback: supabase/rollback/20261226000100_base_places_revisao.rollback.sql

alter table private.base_places
  add column region text check (char_length(region) <= 60),
  add column suggested_tags text[] not null default '{}'
    check (suggested_tags <@ array['samba', 'musica_ao_vivo', 'rooftops']::text[]),
  add column reviewed_by uuid references public.profiles (id) on delete set null,
  add column reviewed_at timestamptz,
  add column review_note text check (char_length(review_note) <= 280);

alter table private.base_places drop constraint base_places_status_check;
alter table private.base_places add constraint base_places_status_check
  check (status in ('candidate', 'approved', 'duplicate_curated', 'duplicate_internal', 'needs_review', 'rejected', 'promoted'));

create index base_places_review_idx on private.base_places (status, fomo_kind, region);

-- Fila de revisão (moderador). Devolve proveniência junto: fonte e licença de cada registro.
create or replace function public.base_places_review_queue(p_status text default 'needs_review', p_region text default null,
  p_kind text default null, p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, name text, fomo_kind text, source_category text, region text, confidence numeric, status text,
  review_flags text[], match_reason text, suggested_tags text[], address text, latitude double precision, longitude double precision,
  sources jsonb, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_moderator() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select b.id, b.name, b.fomo_kind, b.source_category, b.region, b.confidence, b.status, b.review_flags, b.match_reason,
      b.suggested_tags, b.address, b.latitude, b.longitude,
      coalesce((select jsonb_agg(jsonb_build_object('dataset', s.dataset, 'license', s.license) order by s.dataset)
        from private.base_place_sources s where s.base_place_id = b.id), '[]'::jsonb),
      b.reviewed_at
    from private.base_places b
    where b.status = p_status and (p_region is null or b.region = p_region) and (p_kind is null or b.fomo_kind = p_kind)
    order by b.confidence desc, b.name
    limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Resumo para escolher o que revisar (moderador).
create or replace function public.base_places_review_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_moderator() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'estado', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from private.base_places group by 1) x),
    'regiao', (select coalesce(jsonb_object_agg(coalesce(region, '?'), n), '{}') from (select region, count(*) n from private.base_places
               where status in ('candidate', 'needs_review') group by 1) x),
    'tipo', (select coalesce(jsonb_object_agg(coalesce(fomo_kind, '?'), n), '{}') from (select fomo_kind, count(*) n from private.base_places
             where status in ('candidate', 'needs_review') group by 1) x));
end $$;

-- Decisão do moderador. Só sobre candidato, revisão, aprovado ou rejeitado (duplicatas e promovidos não mudam aqui).
create or replace function public.decide_base_place(p_id uuid, p_decision text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare cur text;
begin
  if not private.is_moderator() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'rejected', 'candidate') then raise exception 'decisão inválida' using errcode = '22023'; end if;
  select status into cur from private.base_places where id = p_id for update;
  if cur is null then raise exception 'lugar não encontrado' using errcode = 'P0002'; end if;
  if cur not in ('candidate', 'needs_review', 'approved', 'rejected') then
    raise exception 'este lugar não pode ser decidido aqui (%).', cur using errcode = '22023';
  end if;
  update private.base_places set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(),
    review_note = nullif(left(trim(coalesce(p_note, '')), 280), '')
  where id = p_id;
  return p_decision;
end $$;

revoke all on function public.base_places_review_queue(text, text, text, integer, integer) from public, anon;
revoke all on function public.base_places_review_summary() from public, anon;
revoke all on function public.decide_base_place(uuid, text, text) from public, anon;
grant execute on function public.base_places_review_queue(text, text, text, integer, integer) to authenticated;
grant execute on function public.base_places_review_summary() to authenticated;
grant execute on function public.decide_base_place(uuid, text, text) to authenticated;
