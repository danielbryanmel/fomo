# Entrega 0.2c — liberação de produção (plano; NADA executado)

Produção hoje (17/12/2026): 748 objetos, impressão digital `37e20eec…`, 37 migrações, última `20261207045436`.
Cada passo só começa com **aprovação explícita do dono para aquele passo**. Projeto: `eecdustglctcjirfbsrr`.

## Ordem (reavaliada)

| Passo | O quê | Por que nesta posição |
|---|---|---|
| 1 | `20261207000100_terms_and_account_deletion` | base de tudo: `accept_terms`, exclusão segura, `events.created_by` passa a aceitar nulo |
| 2 | `20261207000200_sync_with_production` | só confirma no histórico o que produção já tem (0 mudanças) |
| 3 | `20261217000100_venue_night_privacy` | **antecipada**: fecha um vazamento que já existe em produção (1 noite pública revela quem abriu). Precisa só do passo 1. O app atual não lê `opened_by` (0 ocorrências na `main`) e não usa `created_by` de noites |
| 4 | merge do PR #1 + deploy de produção | app com aceite por ação, isolamento de Preview, selo DEV (some em produção) |
| 5 | `20261216000100_terms_gate` | só depois do app novo publicado (senão o app antigo não tem como pedir o aceite) |

A `venue_night_privacy` funciona antes e depois da `terms_gate` (teste em `scripts/rollback.test.mjs`), e a
`terms_gate` aplicada depois dela move a versão nova da função normalmente.

## Rotina de cada passo de banco

1. Comparador (só leitura): `node scripts/schema-diff.mjs --compact` → rodar em produção. Só podem aparecer as
   diferenças das migrações ainda pendentes (conferir com `--decode`).
2. Retrato antes: `node scripts/schema-diff.mjs --snapshot-sql` → rodar em produção, salvar `antes-N.json`.
3. Aplicar **só** o arquivo do passo com `apply_migration` (conteúdo exato do arquivo).
4. Retrato depois → `depois-N.json`.
5. `node scripts/schema-diff.mjs --verify antes-N.json depois-N.json supabase/release/0.2c/passo-N-<arquivo>.expected.json`
   (esperado calculado na ordem real de produção por `scripts/release-0.2c-expected.mjs`).
6. Registrar a versão gravada em `supabase/migration-history.json` (+ `sha` do SQL) e salvar os retratos em
   `supabase/applied/prod/`.

## Passo 1 — terms_and_account_deletion

- **SQL:** `supabase/migrations/20261207000100_terms_and_account_deletion.sql` (sem edição).
- **Objetos esperados (8):** `c:events` (created_by aceita nulo), `accept_terms`, `delete_my_account`,
  `my_preferences`, FKs `events_created_by`, `events_moderated_by`, `reports_handled_by`,
  `user_xp_transactions_reviewed_by` (todas `on delete set null`).
- **Testes:** `--verify` código 0; `accept_terms`/`delete_my_account` sem acesso de anon; `my_preferences` de uma
  conta real devolve `termsVersion` nulo (só leitura, pela própria conta não; conferir por catálogo).
- **Rollback:** `supabase/rollback/20261207000100_terms_and_account_deletion.rollback.sql` (PGlite: volta exato).
- **Riscos:** nenhum para quem usa (o app atual não chama as funções novas). Excluir conta passa a funcionar para moderadores.
- **Avançar quando:** `--verify` = 0 e comparador só com os passos 2–5 pendentes. **Aprovação:** sim.

## Passo 2 — sync_with_production

- **SQL:** `supabase/migrations/20261207000200_sync_with_production.sql`.
- **Esperado:** 0 mudanças; os 8 objetos (7 políticas de Storage + `add_place`) já iguais ao esperado.
- **Verify:** `… --verify antes-2.json depois-2.json supabase/release/0.2c/passo-2-….expected.json --allow-noop`.
- **Rollback:** não precisa (não muda nada). **Riscos:** nenhum. **Aprovação:** sim.

## Passo 3 — venue_night_privacy

- **SQL:** `supabase/migrations/20261217000100_venue_night_privacy.sql`.
- **Objetos esperados (4):** `c:events` (sai `opened_by`), `f:public.open_venue_night` (versão sem autor),
  `i:events_opened_by_idx` e `k:events.events_opened_by_fkey` removidos. Fora do comparador: tabela
  `private.venue_night_openers` (conferir: existe, RLS ligada, sem acesso de anon/authenticated).
- **Dados:** a 1 noite de produção com autor tem o vínculo copiado para o privado e `created_by`/`moderated_by`
  limpos. Conferir antes/depois só por contagem (sem mostrar identidades).
- **Testes:** `--verify` = 0; como anônimo (só leitura): `select * from events` não traz `created_by` da noite;
  `select opened_by` → erro de coluna inexistente.
- **Rollback:** `supabase/rollback/20261217000100_venue_night_privacy.rollback.sql` — testado nas duas ordens e
  devolvendo os mesmos valores. **Reexpõe** quem abriu; só em emergência.
- **Riscos:** baixo (o app atual não lê as colunas mexidas). **Avançar quando:** `--verify` = 0 e teste anônimo ok.
  **Aprovação:** sim.

## Passo 4 — merge e deploy do app

- **Ação:** merge do PR #1 na `main` (= deploy de produção pela Vercel).
- **Antes:** CI verde no PR; variáveis de Production na Vercel = projeto de produção (a trava `check-env` barra
  qualquer outro).
- **Testes:** status da Vercel verde; `node scripts/verify-bundle.mjs` no pacote publicado em modo `prod`
  (buscado pelo fomo-dev): só a URL de produção, sem fomo-dev, sem segredos; selo DEV ausente; uma conta real
  (do dono) faz login, abre o mapa sem interrupção e vê a folha de Termos na 1ª ação.
- **Rollback:** Vercel → Promote do deploy `0ff1720`, ou revert do merge.
- **Riscos:** as 8 contas reais verão a folha de Termos na 1ª ação (esperado). **Aprovação:** sim (merge e deploy).

## Passo 5 — terms_gate

- **SQL:** `supabase/migrations/20261216000100_terms_gate.sql`.
- **Objetos esperados (41):** ver `supabase/release/0.2c/passo-5-….expected.json` (inclui
  `private.open_venue_night__impl` já com a versão de privacidade).
- **Testes:** `--verify` = 0; com a conta do dono: sem aceite → 403 `terms_required`; aceitar → ação passa.
- **Rollback:** `supabase/rollback/20261216000100_terms_gate.rollback.sql` (testado; não apaga dados).
- **Riscos:** se entrar antes do app novo, check-in quebra para todos. **Avançar quando:** passo 4 publicado e
  verificado. **Aprovação:** sim.

## Depois

Conferência semanal (segundas 7h52) deve passar a mostrar 0 pendências. Atualizar `CLAUDE.md` e o roadmap.
