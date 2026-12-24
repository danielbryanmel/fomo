-- Rollback da B2a: remove a base importada inteira (lotes, lugares e fontes). Não toca em public.venues.
drop table if exists private.base_place_sources;
drop table if exists private.base_places;
drop table if exists private.place_import_batches;
