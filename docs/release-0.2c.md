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

## Auditoria final (17/12)

| Item | Resultado |
|---|---|
| Ordem | 1 → 2 → 3 → 4 → 5 confirmada. A privacidade (3) roda antes e depois da `terms_gate`; a `terms_gate` (5) só depois do app novo |
| Hashes (`sqlChecksum`, o mesmo do histórico) | passo 1 `2cea7494…` · passo 2 `242292b7…` · passo 3 `5f215bfa…` · passo 5 `3bb2663c…`; `--check-manifest` no CI barra qualquer edição |
| Rollbacks | passo 1 `84bf22ac…`, passo 3 `21c760c5…`, passo 5 `be9d7c69…`; `scripts/rollback.test.mjs` (5 testes): voltam o schema exato e não perdem dados |
| Esperados | `supabase/release/0.2c/passo-{1,2,3,5}-*.expected.json`, gerados na ordem real (8 / 8 no-op / 4 / 41) |
| Produção × repositório | 49 diferenças, **0 fora dos 4 passos pendentes** (as 7 policies de Storage que "faltam" são do passo 2) |
| Passo 2 é no-op mesmo | `add_place` e as 7 policies de produção já têm exatamente o código esperado após o passo 2 |
| Impacto em quem usa | app de produção chama `accept_terms`/`delete_my_account`, mas **nenhuma tela usa** (nem na `main`, nem no PR); lê `profiles.terms_accepted_at`, que não existe (inofensivo, já é assim hoje). Não há botão de excluir conta na UI (achado separado) |
| Dependências app × banco | passo 5 exige o app do passo 4; passos 1–3 não mudam nada que o app atual use (`opened_by` e `created_by` de noites: 0 leituras) |
| `venue_night_privacy` | revisada: idempotente (só age se `opened_by` existir), detecta se a função já foi movida pela `terms_gate`, tabela privada sem acesso de anon/authenticated, limite de 5 noites/24 h conta na tabela privada, exclusão de conta remove o vínculo e mantém a noite. Rollback reexpõe quem abriu (só emergência) |
| Alvo errado | trava abaixo, obrigatória antes de cada passo |

### Trava contra projeto errado (antes de cada passo)

1. `get_project` deve devolver **nome `fomo`, ref `eecdustglctcjirfbsrr`, PostgreSQL 17.12, ACTIVE_HEALTHY**.
2. `node scripts/schema-diff.mjs --history-sql` em produção → `--check-history` deve dar `ok` e a lista de
   pendentes deve começar exatamente pelo arquivo do passo (no fomo-dev os 4 passos já constam
   aplicados, com outras versões: rodar no projeto errado falha aqui).
3. O comparador não pode mostrar nada fora dos passos pendentes.
4. `apply_migration` sempre com `project_id` escrito por extenso, conferido com o item 1.

## Rotina de cada passo de banco (retrato compacto, 17/12)

Pré-voo (só leitura): trava contra projeto errado acima + `--check-history` com o passo como próximo pendente.

1. `node scripts/schema-diff.mjs --compact-sql supabase/release/0.2c/passo-N-….expected.json` → rodar em produção,
   salvar `supabase/applied/prod/passo-N-antes.json`. Retorna: total de objetos, hash de TODO o resto do schema e
   o código de cada objeto do passo (poucos bytes, em vez do retrato inteiro).
2. `apply_migration` no projeto `eecdustglctcjirfbsrr` com o conteúdo exato do arquivo (hash conferido antes).
3. Mesmo SQL do item 1 → `passo-N-depois.json`.
4. `node scripts/schema-diff.mjs --verify-compact passo-N-antes.json passo-N-depois.json supabase/release/0.2c/passo-N-….expected.json`
   (passo 2: `--allow-noop`). Código 0 = o resto do schema ficou idêntico e cada objeto do passo ficou exatamente como o
   esperado. Testado no PGlite: aprova o passo certo, barra "nada mudou" e barra qualquer mudança fora do escopo.
5. Registrar a versão gravada (+ `sha`) em `supabase/migration-history.json`; `--check-history` de novo.

**Parada automática:** qualquer código ≠ 0, divergência no comparador, projeto diferente de `fomo`/`eecdustglctcjirfbsrr`
ou erro do `apply_migration` → paro, não sigo para o próximo passo e reporto. O rollback de cada passo só roda com
aprovação própria.

Linha de base conferida em 17/12 12h (só leitura): 748 objetos, resto `34697d71…`, os 8 objetos do passo 1 iguais ao
estado "antes" simulado (`accept_terms` e `delete_my_account` ainda não existem).

## Execução consolidada (reauditoria de 17/12)

Dependências reais conferidas, sem atalho possível:
- 1 antes de 4: o app novo chama `accept_terms`/`my_preferences` da versão nova.
- 5 depois de 4: com o app antigo, a `terms_gate` recusaria toda ação (ele não sabe pedir o aceite).
- 2 é no-op comprovado em produção (as 8 peças já têm o código final). Não gera trabalho: só registra o histórico.
- 3 não depende de 4 nem de 5 (testado nas duas ordens) e fecha um vazamento real hoje: fica junto de 1 e 2.
- A 1.0 (`mapa_vivo`) não entra na 0.2c: fica na branch `fomo2/1.0-mapa-vivo` até a 0.2c estar publicada.

Agrupamento em **dois blocos**, cada um com parada automática entre os passos:
- **Bloco A — banco, sem efeito visível para quem usa:** passos 1 → 2 → 3, ~10 min.
- **Bloco B — publicação:** passo 4 (merge do PR #1 = deploy) → conferência do pacote publicado (só URL de produção,
  sem fomo-dev, sem segredos, selo DEV ausente) → passo 5 (`terms_gate`) → teste da conta do dono. ~20 min.

Uma única autorização pode cobrir A e B; se qualquer parada automática disparar, nada mais é executado.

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
- **Pré-voo feito em 17/12 (só leitura)** — `supabase/applied/prod/preflight-passo-1-2026-12-17.json`:
  projeto confirmado; histórico 37 (`ok`, 4 pendentes); os 6 objetos existentes do passo 1 estão em produção
  exatamente no estado "antes" simulado e as 2 funções novas não existem; simulação PGlite: `--verify` código 0
  (8/8), teste negativo código 4, rollback volta 748 objetos idênticos. Dados: 71 eventos, 0 relatos, 8
  transações de XP; a migração não altera linhas (os `delete` estão dentro de `delete_my_account`); trocar 4
  FKs trava `events`, `reports`, `user_xp_transactions` por milissegundos.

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
