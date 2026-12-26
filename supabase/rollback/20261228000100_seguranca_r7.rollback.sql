-- Rollback de 20261228000100_seguranca_r7: tira o limite de mensagens e volta o search_path das 4 funções ao padrão.
drop trigger if exists messages_rate_limit on public.messages;
drop function if exists private.messages_rate_limit();
drop index if exists public.messages_sender_time_idx;
alter function public.unaccent_text(text) reset search_path;
alter function private.style_regex(text) reset search_path;
alter function private.matches_prefs(text[], text[], text, text) reset search_path;
alter function private.km(double precision, double precision, double precision, double precision) reset search_path;
