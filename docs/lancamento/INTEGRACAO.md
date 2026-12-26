# Auditoria de integração e ordem definitiva (25/12/2026)

Nada foi mesclado. Verificação feita na integração `fomo2/integracao-r` (#23, "NÃO MESCLAR"), atualizada nesta sprint
com todos os PRs abertos: `tsc` ok, 220/220 testes de scripts (em série), 544/544 testes do banco (PGlite), varredura
de 100 telas sem violação séria do axe.

## Estado de produção (consultado em 25/12, só leitura)

- `main` = 9633f63 (1.1 Ao vivo, #8). Migrações em produção: até `private_exec_hardening` (1.0, 1.1 e 1.2 aplicadas).
- **Pendentes em produção: 3** — `20261224000100_base_places` (B2), `20261225000100_saved_venues` (R4),
  `20261226000100_base_places_revisao` (B3). B2 e B3 já estão no fomo-dev.
- Achado: os branches da base (#9, #21, #28) ainda listavam a 1.1 como pendente (foram criados antes do registro #10).
  Corrigido na integração; ver "Conflitos".

## Mapa dos PRs

| # | Branch | Base | O quê | Situação |
| --- | --- | --- | --- | --- |
| 10 | registro-1.1 | main | registro da 1.1 em produção (manifesto) | **entra primeiro** |
| 13 | r0-fundacao | main | tokens, tipografia, componentes | cadeia R |
| 14 | r1-mapa-premium | #13 | mapa direção C | cadeia R |
| 15 | r2a-presenca-sequencial | #14 | Tô aqui → Como tá → relato | cadeia R |
| 16 | r1-1-mapa-refino | #15 | refino do mapa, cache por área | cadeia R |
| 17 | r3-ficha-lugar | #15 | ficha do lugar | **conflita** com #19 em `venue/[id].tsx` (resolvido no #23) |
| 19 | a11y-qualidade | #16 | zero axe sério | cadeia R |
| 20 | primeira-experiencia | #19 | introdução honesta | cadeia R |
| 22 | visual-ajustes | #20 | continuidade visual | topo da cadeia R |
| 24 | r5-feed-agora | #22 | Feed "Agora" | irmão |
| 25 | r6-perfil | #22 | Perfil | irmão (substitui os selos de 37 px) |
| 26 | r4-salvar-lugar | #22 | salvar lugar (+ migração R4) | irmão |
| 27 | ds-auditoria | #22 | catraca do design system | irmão |
| 29 | mapa-desempenho | #22 | canvas em 2x | irmão |
| 31 | web-tablet | #22 | 768 px sem rolagem lateral | irmão |
| 33 | a11y-alvos | #31 | 44 px, interruptores, pins, catraca de telas no CI | **novo** |
| 34 | ficha-acoes | #26 | salvar/compartilhar na ficha, Chamar a galera | **novo** |
| 36 | rc-fechamento | #34 | excluir conta, eas.json, eventos de compartilhar (migração RC) | sprint RC |
| 37 | r7-seguranca | #36 | limite de mensagens (migração R7), @ do convite, links universais | R7 |
| 38 | r8-legal-lab | #37 | push no app (migração R8), tema nativo, conta nova, textos legais, exclusão pública | R8 |
| 30 | b3-base-estatica-cidade | #22 | `base.json` + crédito Overture | Preview do fomo-dev |
| 32 | base-busca | #30 | busca na base, leitura segura | **novo** |
| 9 | b2-base-importada | 1.1-ao-vivo | estrutura da base (migração B2) | cadeia B |
| 21 | b2c-base-estatica | #9 | gerador de base.json (v1) | cadeia B |
| 28 | b3-pipeline-cidade | #21 | pipeline, revisão, migração B3 | cadeia B |
| 18 | docs-sprint-noturna | main | documentos | só docs |
| 6 | b1-medicao | main | medição da cidade | só scripts/docs |
| 5, 11, 12 | d0 / e1 / e2 | — | **substituídos pelo R1** | fechar sem mesclar (decisão do dono) |
| 23 | integracao-r | main | verificação | **nunca mesclar** |

## Conflitos (todos testados por mescla real)

1. **#17 × #19** em `src/app/venue/[id].tsx` — já resolvido no #23; repetir a mesma resolução.
2. **Cadeia B × #10/#26** em `scripts/rollback.test.mjs`, `scripts/schema-diff.test.mjs`, `supabase/migration-history.json`:
   listas de migração. Resolução correta: 1.1 com as versões de produção; pendentes = B2, R4, B3 (ver commit
   "Integração: B3" no #23).
3. **#33 e #34 × #17** em `src/app/venue/[id].tsx` (e #33 em `ci.yml`/`ExploreMap.web.tsx` com #29): os dois foram
   feitos sobre a ficha antiga. Resolução (commit no #23): ficar com a ficha do R3, reaplicar `minHeight: 44` no link de
   moderação (`styles.underline`) e o `headerRight` com `VenueHeaderActions`; no CI e no mapa, manter as duas partes.
4. Nenhum conflito entre #29, #30, #31, #32 e a cadeia R.

**Verificação da integração completa (25/12, depois de somar #32, #33 e #34):** `tsc` ok; 238/238 testes de scripts
(em série) + 8/8 da busca na base; 544/544 testes do banco; build ok; varredura de 150 telas (25 rotas × 360/390/768 ×
2 temas) com 0 problemas na catraca; axe completo no mapa sem violações.

## Ordem definitiva

1. **#10** (registro da 1.1) — só manifesto; destrava a lista certa de pendentes.
2. **Cadeia R**: #13 → #14 → #15 → #16 → #17 (resolver conflito na ficha) → #19 → #20 → #22.
3. **Irmãos sem migração**: #27 → #29 → #31 → #33 → #24 → #25.
4. **#26** (R4) + aplicar `saved_venues` em produção (com aprovação) → **#34**.
   Depois: **#36** (+ `app_events_share`) → **#37** (+ `seguranca_r7`) → **#38** (+ `push_nativo`, e só então publicar a
   `push-dispatch` nova). Depois que #33 e #38 estiverem na `main`, levar junto o passo "Varredura conta nova" do job
   Telas (hoje só no `ci.yml` da integração, commit 9c8c3a4).
5. **Cadeia B**: #9 → #21 → #28 (resolver listas de migração) + aplicar B2 e B3 em produção (com aprovação).
   Sem a importação no fomo-dev e a revisão humana, B2/B3 em produção ficam vazias — não há risco, mas também não há ganho.
6. **#30 → #32** só depois da decisão de servir a base em produção (o app passa a mostrar 8,7 mil lugares "segundo a base").
7. Docs: #18, #6, este PR.

Cada passo: CI verde no PR, Preview aberto num celular de verdade, e só então o próximo.

**Verificação da integração com a R8 (25/12, noite):** `tsc` ok; 259/259 testes de scripts (em série); banco
574/574 no PGlite e 574/574 em PostgreSQL real; 192 telas com 0 problemas na catraca; conta nova 66 telas, 0
problemas; `deno check` da `push-dispatch`; exportação Android/iOS ok.

## Duplicidades e funcionalidades incompletas

- Dois geradores de base: `scripts/places/base-json.mjs` (B2c, piloto) e `base-cidade.mjs` (B3, cidade). Manter o B3;
  aposentar o B2c depois do #28.
- `useBasePlaces` só na web: no app nativo não há camada de base nem busca na base.
- Salvar lugar depende da migração R4: sem ela, os botões somem (comportamento correto, mas a função não existe em produção).
- Evento de analytics de compartilhamento não existe (lista fechada `app_events`); precisa de migração.

## Riscos

- **Base em produção sem revisão humana**: 8.771 lugares com ~10% de erro esperado no centro (revisão B3). Mitigação:
  regra `nome_nao_noturno`, rótulo "segundo a base", reversão apagando o arquivo.
- **Sem backup automático** no plano grátis do Supabase (ver checklist de lançamento).
- **Testes em paralelo** falham por disputa de CPU em máquina de 2 núcleos; o CI roda em passos separados.
