# Roadmap até 100% (25/12/2026)

Metodologia igual à das sprints anteriores: cada frente pesa implementação, integração, testes, funcionamento real e
validação com pessoas. Código escrito sem uso real não passa de ~80% numa frente.

## Andamento

| Frente | Antes (24/12) | Agora | Concluído nesta sprint | Falta |
| --- | ---: | ---: | --- | --- |
| Fundação | 75 | 77 | CI com 6 jobs (tipos, banco PGlite, PG17, Preview, telas, nativo) | merges, backup |
| Design system | 62 | 62 | — (telas antigas auditadas: já usam os componentes; restam valores soltos em Story e Mensagens) | migrar Story/Mensagens para tokens |
| Mapa | 77 | 77 | — | aparelho real, base no nativo |
| Presença | 57 | 57 | — | uso real (1 check-in real no total) |
| Ficha | 42 | 42 | — | dados reais de relato |
| Feed/social | 40 | 41 | toque duplo não vira erro (produção 30/11) | conteúdo e uso reais |
| Base | 58 | 58 | — (bloqueada pelo segredo) | importar, revisar, publicar |
| Acessibilidade | 72 | 74 | 7 rotas a mais na varredura (32), nota/convidar/publicar | leitor de tela real |
| Validação | 6 | 6 | — | aparelhos e pessoas |
| Lançamento | 40 | 46 | excluir conta, eas.json, pacotes nativos compilam, eventos de compartilhar (migração) | lojas, push nativo, backup |
| **Geral** | **~55** | **~57** | | |

## Sprints restantes (estimativa realista)

| Sprint | Entrega | Depende de Richard | Meta |
| --- | --- | --- | --- |
| 1. Operação | merges na ordem de `INTEGRACAO.md`; 4 migrações em produção; base importada no fomo-dev; backup criptografado | aprovações, `FOMO_DEV_DB_URL`, chave pública | ~65% |
| 2. Aparelhos | Preview aberto em iPhone e Android; correções; medição real do mapa; revisão humana da base (centro) | testar no celular, moderador | ~72% |
| 3. Nativo interno | `eas init`, builds internos, push nativo, links universais, base no mapa nativo | conta Expo, Apple Developer, Google Play | ~80% |
| 4. Beta fechado | 10–20 pessoas, 2–3 noites, analytics, correções | convidar as pessoas | ~88% |
| 5. Lojas | revisão Apple/Google, política nas lojas, monitoramento com alerta | contas, textos, decisão de abrir | ~95% |
| 6. Lançamento | ajustes do beta, base da cidade revisada, abertura pública | decisão | 100% |

**Estimativa: 6 sprints**, se cada passo que depende de você acontecer na semana. O que mais atrasa hoje não é código:
são as aprovações de produção, o segredo do fomo-dev e o teste em aparelho.

## Atualização R7 (25/12, manhã)

Mesma metodologia; "Aplicativo nativo" passa a ser frente própria (antes estava dentro de Lançamento).

| Frente | Antes (RC) | Agora (R7) | Justificativa |
| --- | ---: | ---: | --- |
| Fundação técnica | 77 | 79 | suíte do banco também em PostgreSQL real; testes isolados; 6 jobs de CI verdes |
| Design system | 62 | 63 | conversa em tokens; contraste do balão corrigido |
| Mapa | 77 | 77 | — |
| Presença e check-in | 57 | 57 | — |
| Ficha dos lugares | 42 | 43 | prévia do lugar no WhatsApp |
| Feed e social | 41 | 44 | limite de mensagens (preparado), convite sem falsificação de @, toque duplo |
| Base de lugares | 58 | 58 | bloqueada pelo segredo |
| Acessibilidade | 74 | 75 | contraste das mensagens |
| Validação com usuários | 6 | 6 | nenhuma |
| Preparação para lançamento | 46 | 52 | exclusão de conta, documento mestre, checklists, backup e reversão definidos |
| Aplicativo nativo | (≈20) | 30 | eas.json, pacotes compilam no CI, links universais/App Links prontos; sem build real |
| **Geral** | **~57** | **~59** | |

## Atualização R8 (25/12, noite)

Mesma metodologia. Código sem aparelho ou sem uso real continua limitado: o push e o tema nativo estão em **C A**, não em **D**.

| Frente | R7 | R8 | Justificativa |
| --- | ---: | ---: | --- |
| Fundação técnica | 79 | 80 | `deno check` da função no CI; conta nova no CI; banco 574/574 em PGlite e PostgreSQL real |
| Design system | 63 | 63 | — |
| Mapa | 77 | 77 | mapa nativo acompanha o tema (sem aparelho) |
| Presença e check-in | 57 | 57 | — (0 check-ins e 0 relatos reais na última semana) |
| Ficha dos lugares | 43 | 43 | — |
| Feed e social | 44 | 45 | card do ano sem check-in corrigido (estava em produção); estados vazios cobertos |
| Base de lugares | 58 | 58 | bloqueada pelo segredo |
| Acessibilidade | 75 | 76 | 66 telas de conta nova na catraca; link de 21 px corrigido |
| Validação com usuários | 6 | 6 | nenhuma |
| Preparação para lançamento | 52 | 55 | auditoria P0/P1/P2 com evidência; exclusão pública (Play); texto legal único; roteiros de build/beta/noite; regra dos 14 dias da Play |
| Aplicativo nativo | 30 | 38 | push no app (C A), tema claro/escuro, criptografia isenta; ainda nenhum build |
| **Geral** | **~59** | **~60** | |

**Sprints restantes: continuam 6.** Novidade de calendário: se o Android for pela Play com conta pessoal, o beta precisa
durar **pelo menos 14 dias** com ≥ 12 testadores na faixa fechada. Esse é um piso de tempo que código não encurta.
