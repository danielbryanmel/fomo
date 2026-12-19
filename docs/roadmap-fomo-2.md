# FOMO 2.0 — Roadmap e estado real (19/12/2026)

## Decisões que valem para todo o roadmap

- **Estratégia híbrida**, **reconstrução incremental** e **direção visual: evoluir, não reconstruir tudo**.
- **Público:** descoberta de lugares e vida noturna. **Tela inicial e Explore: o mapa.**
- **Conteúdo social: misto** (lugares + o que a galera conta). **Base aberta** de estabelecimentos.
- **Diferencial central:** informação dinâmica e confiável sobre o que acontece nos lugares **agora**
  (recência, quantidade de relatos visível, "Seja o primeiro a contar como está"). Não virar catálogo.
- Ordem das fases: 0 Fundação → 1 Mapa vivo (+ ao vivo por lugar logo em seguida) → 2 Fichas e base
  aberta → 3 Social, listas, avaliações → 4 Expansão e inteligência.

## Fase 0 — Fundação técnica confiável

Critérios de aceite (cada um só conta com evidência verificável):

| # | Critério | Estado | Evidência |
|---|---|---|---|
| 1 | CI roda `tsc` + testes do banco a cada push | ✅ | GitHub Actions verde no PR #1 |
| 2 | Comparador schema × produção, histórico mapeado, `--verify` antes/depois | ✅ | `scripts/schema-diff.mjs`, 14+6 testes |
| 3 | Aceite dos termos privado (`user_prefs`) em produção | ✅ | migração 1 aplicada e verificada (07/12) |
| 4 | Migrações 2 e 3 (exclusão de conta segura, sync) em produção | ⏳ | aplicadas e verificadas só no fomo-dev |
| 5 | Termos exigidos no servidor (`terms_gate`) em produção | ⏳ | 382 testes PGlite/PG17 + fomo-dev; falta produção |
| 6 | App com aceite por ação publicado em produção | ⏳ | no PR #1; depende de merge + deploy aprovados |
| 7 | Preview nunca usa o banco de produção (trava + escolha pelo código) | ✅ | build 28fb8f5 barrado; 0282672 verde; build local de Preview com vars de produção embute só o fomo-dev |
| 8 | Evidência no Preview publicado de que usa só o fomo-dev | ✅ | 17/12: o build da própria Vercel do commit `4705e9b` (deploy `dpl_5PhTdf9Ms…`, branch `fomo2/0.1-linha-de-base`) conferiu o pacote publicado e avisou o fomo-dev (`build-beacon`, origem ASN Vercel, 04:33 UTC): 52 arquivos, URL Supabase só `wxgedfotamcfqvewbfxh`, chave publicável do fomo-dev, 0 URLs de produção, 0 segredos. O build só publica se essa conferência passar. Logs: 0 acessos do Preview em produção. Ressalva não bloqueante: o selo DEV em execução e o `api/og.js` não foram vistos rodando (Preview protegido por login Vercel, nunca aberto) |
| 9 | fomo-dev funcional: schema = repositório, 69 lugares, 3 contas, login por @ | ✅ | impressão digital 774 = repo; hash dos 69 = produção; função v2 |
| 10 | Testes A–H contra o fomo-dev (API real) | ✅ | 17/12 madrugada, com a origem do Preview: A–H aprovados pela API (F no servidor; a tela real do Preview não foi exercitada, só o mock). G com pendência de produto (acento) registrada na 1.0 |
| 11 | Conferência semanal de divergências (só leitura) | ✅ | tarefa agendada, segundas 7h52 |
| 12 | "Noite do lugar" não revela quem a abriu | ⏳ | corrigido no repositório e no fomo-dev (migração `venue_night_privacy`, 16 testes, rollback testado, teste H aprovado). Falta produção: passo 3 da 0.2c (1 noite pública revela quem abriu) |

**Fase 0: 8 de 12 critérios (67%).** 0.2b concluída (critérios 8 e 10; o 12 passa para a produção).
Falta **1 entrega**, a **0.2c — Release de produção** (critérios 4, 5, 6 e 12), em 5 passos com aprovação
individual: 1 `terms_and_account_deletion` (pré-voo feito, aguardando aprovação) → 2 `sync` (no-op confirmado)
→ 3 `venue_night_privacy` → 4 merge + deploy → 5 `terms_gate`. Plano auditado: `docs/release-0.2c.md`.
~0,5 dia de execução acompanhada.

Instrumentação mínima e limpeza de variáveis antigas da Vercel saíram da Fase 0 (a primeira entra na 1.0;
a segunda é defesa extra, porque o build já ignora as variáveis fora de produção).

## Fase 1 — Mapa vivo

### 1.0 Mapa Vivo — pronta para publicar depois da 0.2c (PR #2, branch `fomo2/1.0-mapa-vivo`)
Estados separados (não equivalentes). "Preview ✅ pacote" = o build da Vercel conferiu que o pacote só usa o fomo-dev
(último: `77f5583`, `dpl_2xSoev4e…`); a tela no Preview não é exercitada (login Vercel), a tela é testada no build de
demonstração em 390 px e o banco pela API real do fomo-dev.

| # | Critério | Implementado | Testado | Preview | Produção | Evidência |
|---|---|---|---|---|---|---|
| 1 | Mapa com estado ao vivo em até 2 s em 4G | ✅ | ❌ simulado | ✅ pacote | — | servidor 61 ms com 10 mil lugares; app simulado: 1,6 s volta/CPU rápida, 3,2 s celular médio, 4,7 s 1ª visita (`docs/perf-1.0.md`); abertura animada de ~4,8 s impede (decisão do dono); medição real via `map_ready` após publicar |
| 2 | Relato vencido nunca como "agora"; idade sempre visível | ✅ | ✅ | ✅ pacote | — | 451 testes + 5 de frescor + capturas |
| 3 | Seis chips | ✅ | ✅ | ✅ pacote | — | taxonomia + gatilho; tags de produção aguardam revisão |
| 4 | Busca por nome e bairro sem depender de acento | ✅ | ✅ | ✅ pacote | — | testes + fomo-dev real |
| 5 | Nenhuma identidade de quem relatou ou fez check-in | ✅ | ✅ | ✅ pacote | — | testes + fomo-dev real; anônimo 401 |
| 6 | Instrumentação mínima (90 dias) | ✅ | ✅ | ✅ pacote | — | `app_events` + `map_ready` |

**1.0: 5/6 testados (83%) · 0/6 em produção.** Release: 3 migrações (26 + 1 + 1 objetos), esperados em
`supabase/release/1.0`, rollbacks exatos testados.

### 1.1 Ao vivo por lugar — em desenvolvimento no fomo-dev (branch `fomo2/1.1-ao-vivo`)
| # | Critério | Implementado | Testado | Preview | Produção | Evidência |
|---|---|---|---|---|---|---|
| 1 | Bloco Agora com lotação, vibe, fila e música só de relatos válidos | ✅ | ✅ | ⏳ | — | `venue_live` + testes + captura 390 px |
| 2 | Linha do tempo sem horas inventadas | ✅ | ✅ | ⏳ | — | só horas com relato, um voto por pessoa/hora |
| 3 | Aviso de desatualização (30 min) e sumiço aos 90 min | ✅ | ✅ | ⏳ | — | frescor no relógio do servidor |
| 4 | Confiança calculada no servidor e explicada | ✅ | ✅ | ⏳ | — | faixas alta/média/baixa (aprovação do dono pendente) |
| 5 | Amigos lá agora com privacidade | ❌ | ❌ | — | — | próximo bloco |

Também na 1.1: **um voto por pessoa** (fecha manipulação: uma pessoa virava "3 relatos") e **anônimo fora de 7
funções antigas**. Decisões pendentes em `docs/plano-1.1-ao-vivo.md`.
**1.1: 4/5 testados (80%) · 0/5 em produção.**

## Fases 2–4 — não iniciadas
Fichas completas e base aberta (importação OpenStreetMap, horário verificado / "Aberto agora"),
social/listas/avaliações, expansão e inteligência. Critérios a detalhar quando chegarem.

## Percentual por critérios definidos (denominador fixo: 12 + 6 + 5 = 23)
- Fase 0: 8/12 (67%) — os 4 que faltam dependem só da 0.2c em produção.
- 1.0: 5/6 testados (83%) · 0/6 em produção.
- 1.1: 4/5 testados (80%) · 0/5 em produção.
- FOMO 2.0: 17/23 com evidência (74%) · critérios de produto em produção: 0.

## Entregas restantes e tempo
1. **0.2c** — pronta, aguardando autorização: ~30 min acompanhados.
2. **1.0** — publicar (3 migrações + tags revisadas + merge do PR #2) e resolver o critério de 2 s: ~0,5 dia + decisão sobre a abertura.
3. **1.1** — amigos lá agora + decisões de produto + publicação: ~1,5 dia.
Total: ~2–2,5 dias de trabalho + janelas de aprovação.
