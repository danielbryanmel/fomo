-- Desfaz 20261225000100_saved_venues.sql. APAGA os lugares salvos (não há outra cópia): só com pedido explícito do dono.
drop trigger if exists saved_venues_limit on public.saved_venues;
drop function if exists private.saved_venues_limit();
drop table if exists public.saved_venues;
