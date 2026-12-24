# R4 · Salvar lugar

Branch `fomo2/r4-salvar-lugar`, a partir de `fomo2/visual-ajustes` (#22), irmã de R5/R6. **Contém uma migração PREPARADA e NÃO APLICADA** (nem no fomo-dev, nem em produção).

## Por que agora

Salvar é o gesto mais barato de intenção ("quero ir lá") e a base de listas, lembretes ("o lugar que você salvou encheu") e do mapa pessoal. Hoje só dá para salvar **rolês** (eventos), não **lugares** — e o lugar é a entidade central do FOMO.

## O que tem

| Parte | Detalhe |
| --- | --- |
| Migração `20261225000100_saved_venues.sql` | tabela `saved_venues (user_id, venue_id, created_at)`, RLS "só a própria pessoa" com `(select auth.uid())`, só lugar **ativo**, anônimo sem acesso, limite de 500 por pessoa (gatilho em `private`, sem execução pelo cliente) |
| Rollback | `supabase/rollback/20261225000100_saved_venues.rollback.sql` (apaga os salvos — só com pedido seu) |
| Manifesto | registrada como pendente (`prod: null`) |
| Termos | salvar não publica nem registra presença → isento do aceite, como `saved_events` (classificado no teste do banco) |
| App | botão de salvar no cartão do lugar (ao lado do Fechar); aba **Lugares** em "Quero ir" (primeira quando existe); registra `venue_saved` (evento já permitido) |
| Sem a tabela | o repositório devolve `null` e **os botões somem** — o app não quebra no Preview nem em produção antes da migração |

## Testes

| Tipo | Resultado |
| --- | --- |
| Banco (PGlite) | **525 passando** (9 novos: salvar, duplicado, em nome de outro, lugar inativo, anônimo, cada um só vê os seus, não apaga o de outro, tirar, limite); política com `(select auth.uid())` |
| Rollback | volta ao estado anterior (teste de rollback, 14) |
| Manifesto | `--check-manifest` ok (pendente) ; `schema-diff --local` ok |
| Script | `scripts/salvar-lugar.test.mjs` (4, no CI) |
| Navegador (modo demonstração) | salvar pelo cartão → "Salvo em Quero ir." → aba Lugares · 1 → tirar; 1 chamada por toque; axe sem violação séria, dois temas |
| Supabase real | **não testado** (a tabela não existe em nenhum banco) |

## Para aplicar (depende de você)

1. fomo-dev: `apply_migration` com o arquivo → `--verify` antes/depois → abrir o Preview e salvar/tirar.
2. Produção: mesma coisa, com sua autorização explícita, depois de mesclar a cadeia até #22.
3. Registrar a versão em `supabase/migration-history.json`.

## Critérios de aprovação

1. Sem a migração: nenhum botão de salvar aparece e nada quebra.
2. Com a migração: salvar e tirar em um toque, refletido no cartão e em "Quero ir" na hora.
3. Ninguém vê os salvos de outra pessoa (coberto no banco).
