-- Aceite dos Termos (com 18+): onde guardar sem expor.
--
-- Substitui a antiga 20261202000200_beta.sql (nunca aplicada em produção), que punha
-- terms_accepted_at/terms_version em public.profiles. profiles tem SELECT na tabela inteira para
-- anon e authenticated e a política deixa ler qualquer perfil: qualquer coluna nova ficaria pública.
--
-- Aqui as colunas vão para public.user_prefs, que tem RLS e nenhum acesso direto de anon/authenticated
-- (revoke all em 20261203000200). Só funções do servidor leem e escrevem; cada pessoa lê o próprio
-- aceite por my_preferences() (definida em 20261207000100). Esta migração não cria nenhuma função.

alter table public.user_prefs add column if not exists terms_accepted_at timestamptz;
alter table public.user_prefs add column if not exists terms_version text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_prefs_terms_version_check') then
    alter table public.user_prefs add constraint user_prefs_terms_version_check
      check (terms_version is null or char_length(terms_version) between 1 and 20);
  end if;
end $$;
-- garante que continua sem acesso direto (nenhum grant novo nesta migração)
revoke all on public.user_prefs from anon, authenticated;
