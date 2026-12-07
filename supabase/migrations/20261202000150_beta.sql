-- Pronto para o beta: colunas do aceite dos termos (com 18+).
--
-- As funções accept_terms() e delete_my_account() NÃO são criadas aqui: elas nascem só em
-- 20261207000100_account_deletion_safety.sql, já com search_path vazio e todas as validações.
-- Assim não existe, em nenhum momento, uma versão menos restrita delas no banco.
-- (Esta migração nunca foi aplicada em produção: ela dividia a versão 20261202000200 com growth.)

alter table public.profiles add column if not exists terms_accepted_at timestamptz;
alter table public.profiles add column if not exists terms_version text check (char_length(terms_version) <= 20);
grant select (terms_accepted_at, terms_version) on public.profiles to authenticated;
