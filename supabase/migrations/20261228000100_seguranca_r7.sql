-- R7 · Segurança: PREPARADA, NÃO APLICADA (nem fomo-dev, nem produção).
-- 1) Mensagens sem limite no servidor: quem está numa conversa podia inserir quantas quisesse, e DM é aberta a
--    qualquer pessoa (cai em "Solicitações"). Limite por remetente: 20 por minuto e 1.000 por dia (uma conversa
--    animada de grupo fica bem abaixo disso). Vale para inserção direta e para respostas a story (mesma tabela).
-- 2) Advisor de produção "function_search_path_mutable": 4 funções sem search_path fixo. Todas usam só funções
--    nativas (translate, sqrt, cos, regex) ou chamam private.* com o schema escrito; search_path vazio é seguro.
-- O app já mostra "Muitas ações em pouco tempo. Tente mais tarde." para rate_limited (mappers.ts).
-- Rollback: supabase/rollback/20261228000100_seguranca_r7.rollback.sql

create index if not exists messages_sender_time_idx on public.messages (sender_id, created_at desc);

create or replace function private.messages_rate_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 20
     or (select count(*) from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 day') >= 1000 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  return new;
end $$;
revoke all on function private.messages_rate_limit() from public, anon, authenticated;

drop trigger if exists messages_rate_limit on public.messages;
create trigger messages_rate_limit before insert on public.messages
  for each row execute function private.messages_rate_limit();

alter function public.unaccent_text(text) set search_path = '';
alter function private.style_regex(text) set search_path = '';
alter function private.matches_prefs(text[], text[], text, text) set search_path = '';
alter function private.km(double precision, double precision, double precision, double precision) set search_path = '';
