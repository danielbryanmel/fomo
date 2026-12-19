# FOMO 2.0 — Roadmap e estado real (19/12/2026, 0.2c em produção)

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
| 4 | Migrações 2 e 3 (exclusão de conta segura, sync) em produção | ✅ | 19/12: `20261219043826` e `20261219044032` em produção; verify compacto código 0 (8/8 e no-op 8/8), resto do schema idêntico |
| 5 | Termos exigidos no servidor (`terms_gate`) em produção | ✅ | 19/12: `20261219044925`, verify 41/41; teste em transação desfeita: sem aceite `terms_required`, versão errada `invalid_version`, com aceite abre noite + check-in + relato |
| 6 | App com aceite por ação publicado em produção | ✅ | PR #1 mesclado (`1c7b187`), Vercel success; pacote publicado: só Supabase de produção, 0 segredos, 0 ref do fomo-dev, commit do merge; 70 RPCs do app existem em produção |
| 7 | Preview nunca usa o banco de produção (trava + escolha pelo código) | ✅ | build 28fb8f5 barrado; 0282672 verde; build local de Preview com vars de produção embute só o fomo-dev |
| 8 | Evidência no Preview publicado de que usa só o fomo-dev | ✅ | 17/12: o build da própria Vercel do commit `4705e9b` (deploy `dpl_5PhTdf9Ms…`, branch `fomo2/0.1-linha-de-base`) conferiu o pacote publicado e avisou o fomo-dev (`build-beacon`, origem ASN Vercel, 04:33 UTC): 52 arquivos, URL Supabase só `wxgedfotamcfqvewbfxh`, chave publicável do fomo-dev, 0 URLs de produção, 0 segredos. O build só publica se essa conferência passar. Logs: 0 acessos do Preview em produção. Ressalva não bloqueante: o selo DEV em execução e o `api/og.js` não foram vistos rodando (Preview protegido por login Vercel, nunca aberto) |
| 9 | fomo-dev funcional: schema = repositório, 69 lugares, 3 contas, login por @ | ✅ | impressão digital 774 = repo; hash dos 69 = produção; função v2 |
| 10 | Testes A–H contra o fomo-dev (API real) | ✅ | 17/12 madrugada, com a origem do Preview: A–H aprovados pela API (F no servidor; a tela real do Preview não foi exercitada, só o mock). G com pendência de produto (acento) registrada na 1.0 |
| 11 | Conferência semanal de divergências (só leitura) | ✅ | tarefa agendada, segundas 7h52 |
| 12 | "Noite do lugar" não revela quem a abriu | ✅ | 19/12: `20261219044149` em produção, verify 4/4; 1 vínculo movido para `private.venue_night_openers` (ilegível para anon/authenticated), coluna `opened_by` removida |

**Fase 0: 12 de 12 critérios (100%) — concluída em produção em 19/12/2026.** Registro: `supabase/applied/prod/0.2c/`.

Instrumentação mínima e limpeza de variáveis antigas da Vercel saíram da Fase 0 (a primeira entra na 1.0;
a segunda é defesa extra, porque o build já ignora as variáveis fora de produção).

## Fase 1 — Mapa vivo

### 1.0 Mapa Vivo — PUBLICADA em produção em 19/12/2026 (PR #2 `840ef43` → `main` `40ad843`; evidências em `supabase/applied/prod/1.0`)
Estados separados (não equivalentes). "Preview ✅ pacote" = o build da Vercel conferiu que o pacote só usa o fomo-dev
(último: `77f5583`, `dpl_2xSoev4e…`); a tela no Preview não é exercitada (login Vercel), a tela é testada no build de
demonstração em 390 px e o banco pela API real do fomo-dev.

| # | Critério | Implementado | Testado | Preview | Produção | Evidência |
|---|---|---|---|---|---|---|
| 1 | Mapa com estado ao vivo em até 2 s em 4G | ✅ | ✅ simulado | ✅ pacote | ✅ | 19/12: abertura do logo só na 1ª vez; abrir→pins visíveis (7 repetições, 4G típico, celular médio): mediana 1,78 s nas aberturas seguintes (CPU rápida 0,96 s; denso 2,0 s; pós-atualização 3,5 s; 1ª abertura 6,8 s com o logo de propósito). Validação final = `map_ready` real (meta p50 ≤ 2 s, p90 ≤ 3 s) |
| 2 | Relato vencido nunca como "agora"; idade sempre visível | ✅ | ✅ | ✅ pacote | ✅ | 451 testes + 5 de frescor + capturas |
| 3 | Seis chips | ✅ | ✅ | ✅ pacote | ✅ | taxonomia + gatilho; 16 tags auditadas por fonte (`docs/tags-1.0.md`) |
| 4 | Busca por nome e bairro sem depender de acento | ✅ | ✅ | ✅ pacote | ✅ | testes + fomo-dev real |
| 5 | Nenhuma identidade de quem relatou ou fez check-in | ✅ | ✅ | ✅ pacote | ✅ | testes + fomo-dev real; anônimo 401 |
| 6 | Instrumentação mínima (90 dias) | ✅ | ✅ | ✅ pacote | ✅ | `app_events` + `map_ready` + recusa em Configurações (apaga na hora) + só identificadores; Política atualizada sem novo aceite (fundamentação em `docs/release-1.0.md`) |

**1.0: 6/6 testados · 6/6 publicados em produção · 0/6 validados com uso real (critério 1 aguarda 7 dias de `map_ready`; sem acesso real desde o deploy).** Release: 4 migrações
(26 + 1 + 1 + 4 objetos) e 1 arquivo de dados; pré-voo e ensaio completos; 438 testes PGlite e PostgreSQL 17.12.
Uso real: `map_ready` com abertura (1ª/seguintes) e rede; relatório `scripts/perf/map-ready-report.sql` (7 dias, mínimo 30 amostras).

### 1.1 Ao vivo por lugar — concluída no fomo-dev (branch `fomo2/1.1-ao-vivo`, plano `docs/release-1.1.md`)
| # | Critério | Implementado | Testado | Preview | Produção | Evidência |
|---|---|---|---|---|---|---|
| 1 | Bloco Agora com lotação, vibe, fila e música só de relatos válidos | ✅ | ✅ | ⏳ | — | `venue_live` + testes + captura 390 px |
| 2 | Linha do tempo sem horas inventadas | ✅ | ✅ | ⏳ | — | só horas com relato, um voto por pessoa/hora |
| 3 | Aviso de desatualização (30 min) e sumiço aos 90 min | ✅ | ✅ | ⏳ | — | frescor no relógio do servidor |
| 4 | Confiança calculada no servidor e explicada | ✅ | ✅ | ⏳ | — | faixas alta/média/baixa decididas (1 pessoa nunca passa de baixa); texto de cada faixa na tela |
| 5 | Amigos lá agora com privacidade | ✅ | ✅ | ⏳ | — | `20261220000200_amigos_agora`: presença de 3 h ou até "Saí", só o check-in mais recente vale, só amigos mútuos visíveis, demais só como número ≥ 3; 22 testes; ponta a ponta no fomo-dev em transação desfeita |

Também na 1.1: **um voto por pessoa** (fecha manipulação: uma pessoa virava "3 relatos") e **anônimo fora de 7
funções antigas** + 4 funções internas fechadas. Decisões e revisão de segurança em `docs/plano-1.1-ao-vivo.md`.
**1.1: 5/5 testados (100%) · 0/5 em produção.** 3 migrações (9 + 6 + 4 objetos), 516 testes (com a 1.2) PGlite e PostgreSQL 17.12.

### 1.2 Privacidade dos perfis — correção de segurança (PR #3, branch `fomo2/1.2-perfis`, plano `docs/release-1.2.md`)
Fora do denominador de 23 (é correção, não critério de produto), mas obrigatória antes da 1.1.
Visitante sem conta e outras contas liam colunas privadas de `profiles` (modo discreto, quem convidou, preferências);
8 funções devolviam o perfil inteiro. Corrigido no banco (permissão por coluna, `my_profile`, filtro nas 8 funções) e no app
(só colunas públicas). 29 testes negativos, PGlite e PostgreSQL 17.12, aplicado no fomo-dev e conferido com as contas de teste.
**Estado: testada no fomo-dev · 0 em produção.**

## Fases 2–4 — não iniciadas
Fichas completas e base aberta (importação OpenStreetMap, horário verificado / "Aberto agora"),
social/listas/avaliações, expansão e inteligência. Critérios a detalhar quando chegarem.

## Percentual por critérios definidos (denominador fixo: 12 + 6 + 5 = 23)
| Situação | Fase 0 | 1.0 | 1.1 | Total |
|---|---|---|---|---|
| Implementados | 12 | 6 | 5 | 23/23 (100%) |
| Testados | 12 | 6 (critério 1 simulado) | 5 | 23/23 (100%) |
| Comprovados no Preview (tela aberta) | — | 0 (só pacote) | 0 (só pacote) | 0/11 de tela |
| Publicados em produção | 12 | 6 | 0 | 18/23 (78%) |
| Validados com uso real | 12 | 0 | 0 | 12/23 (52%) |

Indicador geral de conclusão (média das 4 situações com critério de produção): implementado 100%, testado 100%,
publicado 78%. **Indicador de publicação: 78%.**

## Entregas restantes e tempo
1. **1.0**: publicada em 19/12; coleta do `map_ready` até 26/12 (relatório diário automático).
2. **1.2**: publicar logo depois da 1.0 (≈ 40 min).
3. **1.1**: publicar depois da 1.2 (≈ 1 h).
Execução total ≈ 3 h, em três janelas de autorização; validação de uso real ao fim dos 7 dias.
