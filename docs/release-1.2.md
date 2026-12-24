# Release 1.2 Privacidade dos perfis — plano de publicação (preparado em 19/12/2026)

Branch `fomo2/1.2-perfis` (PR #3, base `main`), que contém a 1.0 publicada e o registro dela. Vai **antes da 1.1**. Nada aplicado em produção.

## Auditoria de 19/12, depois da 1.0 publicada
- Compatível com a nova `main`: PR #3 sem conflito; o histórico já tem as 4 migrações da 1.0 com versão e md5 de produção.
- **Pré-voo em produção** (só leitura, `scripts/preflight-1.2.mjs`, evidência em `supabase/applied/prod/1.2/preflight-2026-12-19.json`):
  as 12 chaves que a 1.2 toca, **0 divergências**, 812 objetos = esperado. As 8 funções e as permissões de `profiles` estão
  exatamente como o repositório prevê.
- Ensaio (`scripts/dryrun-1.2.mjs`): verify ok (812 → 814) e o rollback volta exatamente ao retrato inicial.
- 467 testes no PGlite e no PostgreSQL 17.12, 34 de ferramentas (incluindo `profile-cols`), `tsc` limpo.
- md5 do arquivo: `645a7bf15b077b9e040e099c6a543143`.

## Problema (pré-existente, encontrado na revisão de segurança da 1.1)
- A tabela `profiles` liberava todas as colunas para anon e authenticated. Com a chave pública, qualquer pessoa, mesmo sem
  conta, lia `discreet_mode`, `invited_by`, `default_checkin_visibility`, `push_nudges`, `pronoun`, `is_moderator` e
  `username_changes` de todo mundo.
- Oito funções SECURITY DEFINER (`conversation_info`, `event_friends`, `group_json`, `group_locations_json`, `inbox`,
  `stories_tray`, `story_viewers`, `suggested_people`) devolviam o perfil inteiro de outras pessoas para quem tinha conta.

## Correção (banco e API, não só tela) — `20261221000100_profile_privacy.sql`
- Permissão **por coluna**: anon e authenticated leem só 16 colunas públicas: id, @, nome, foto, bio, cidade, perfil privado,
  nível, XP, credibilidade, contadores, data e demo.
- `my_profile()`: a própria pessoa lê a própria linha completa (configurações, modo discreto, notificações). Nunca a de outra pessoa.
- As 8 funções passam o perfil por `private.public_profile_json`, que só deixa sair as colunas públicas.
- O app pede só as colunas públicas (`PROFILE_COLS`). Configurações e notificações usam `my_profile()`.
- Telas sem login seguem funcionando, porque usam só colunas públicas:
  - convite (lê `events`);
  - prévia de post (`api/og.js`, `author:profiles(username)`).
- A edição do próprio perfil não muda (permissões de UPDATE por coluna já existiam).

## Evidências (fomo-dev / repositório)
- 467 testes no PGlite e no PostgreSQL 17.12, 0 falhas. Entre eles, **29 testes negativos novos**:
  - anon e outra conta recusados em cada uma das 9 colunas privadas;
  - `select *` recusado para anon e para conta;
  - colunas públicas e prévia de post sem conta funcionando;
  - `my_profile` só da própria pessoa;
  - as 8 funções sem coluna privada;
  - varredura que falha se qualquer função privilegiada voltar a devolver o perfil inteiro.
- `scripts/profile-cols.test.mjs` (também no CI): falha se o app voltar a pedir `profiles(*)` e confere que a lista do app
  é igual à da migração.
- Rollback exato (`scripts/rollback.test.mjs`). O comparador agora cobre permissões por coluna (`gc:`), então o verify
  enxerga essa mudança.
- fomo-dev com a migração aplicada. Teste com as contas de teste, em transação desfeita:
  - conta lê o próprio perfil público e o `my_profile`, e atualiza a bio;
  - leitura direta de `discreet_mode` recusada;
  - sugestões sem colunas privadas;
  - anon recusado em `invited_by` e lendo @, nome e foto normalmente.

## Bloco A — banco (parada automática)
| Passo | Arquivo | Objetos | Esperado | Rollback |
|---|---|---|---|---|
| 1 | `20261221000100_profile_privacy.sql` | 12 (2 novos, 10 alterados) | `supabase/release/1.2/passo-1-…` | `supabase/rollback/20261221000100_profile_privacy.rollback.sql` |

Vai de 812 para 814 objetos. O procedimento é o mesmo da 1.0: pré-voo, `--compact-sql` antes e depois, `apply_migration`,
`--verify-compact` com código 0 e o registro no histórico.

## Ordem: app antes do banco, sem janela de indisponibilidade
O app no ar (1.0) pede `profiles(*)`, o que quebraria com a permissão por coluna. O app da 1.2 funciona com os dois bancos:
lê só colunas públicas e, enquanto `my_profile()` não existir, cai na leitura antiga (marcada "legado pré-1.2").
1. Merge da 1.2 na `main` → deploy → conferir o pacote (Supabase de produção, 0 segredos, sem `profiles(*)`).
2. Aplicar a migração com o verify.
3. Teste em transação desfeita com conta sintética: Configurações (`my_profile`), perfil público, sugestões, conversas,
   anon recusado nas colunas privadas.

Se o passo 2 falhar, o app novo segue funcionando com o banco antigo (que ainda tem o vazamento) e a execução para.

## Rollback
- Banco: o arquivo de rollback. Ele devolve a leitura da tabela inteira e as 8 funções antigas, ou seja, reabre o vazamento.
  Use só em emergência.
- App: Promote do deploy da 1.0, **só depois de reverter o banco**, porque o app da 1.0 precisa do `select *`.
