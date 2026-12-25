-- Desfaz 20261226000100_base_places_revisao.sql. Lugares 'approved' voltam a 'candidate' (a decisão se perde).
drop function if exists public.decide_base_place(uuid, text, text);
drop function if exists public.base_places_review_summary();
drop function if exists public.base_places_review_queue(text, text, text, integer, integer);
drop index if exists private.base_places_review_idx;
update private.base_places set status = 'candidate' where status = 'approved';
alter table private.base_places drop constraint base_places_status_check;
alter table private.base_places add constraint base_places_status_check
  check (status in ('candidate', 'duplicate_curated', 'duplicate_internal', 'needs_review', 'rejected', 'promoted'));
alter table private.base_places drop column review_note, drop column reviewed_at, drop column reviewed_by,
  drop column suggested_tags, drop column region;
