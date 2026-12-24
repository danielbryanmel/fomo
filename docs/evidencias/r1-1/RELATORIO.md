# R1.1 · Refino do mapa — relatório

Branch `fomo2/r1-1-mapa-refino`, criada a partir da R2a (`fomo2/r2a-presenca-sequencial`, 07fead2).
**Depende da R2a:** usa `onLiveChanged` (R2a) para forçar nova leitura da área após um relato. O PR aponta para a branch da R2a; se a R2a mudar, esta branch precisa de rebase.
Nada foi para produção: sem merge, sem migração, sem dado real. Todas as medições abaixo são no build de laboratório (dados de demonstração, ruas bloqueadas neste ambiente, renderização por software).

## O que mudou (problema → correção)

| Problema da auditoria pós-R1 | Correção | Onde |
| --- | --- | --- |
| Contador do topo e chip "Agora · 5" repetiam o mesmo número | O número fica só no topo; o chip é só "Agora" (filtro) | `MapFilterChips.tsx`, `MapTopBar.tsx` |
| Folha recolhida alta demais | Altura adaptável: 276 px com carrossel ao vivo, 204 px sem relato (antes 268 sempre). Carregando usa a altura cheia (o esqueleto do carrossel), para a folha não encolher e crescer na abertura | `index.tsx` |
| Pins conhecidos amontoados de longe | Abaixo do zoom 14, lugar conhecido **sem relato** vira um ponto de 10 px sem ícone (antes 22 px com ícone). A área de toque continua ~30 px. Selecionado e ao vivo não mudam | `ExploreMap.web.tsx` (CSS) |
| Agrupamentos cinzas grandes | Raio 7–13 px (antes 9–17), opacidade 26% com aro 1,5 px (antes 16%) | `ExploreMap.web.tsx` |
| Nomes cortados no carrossel | Nome em até 2 linhas; cartão 248 px (antes 232). Ex.: "Backyard (255 Food & Booze)" cortava, agora não | `LiveNowCard.tsx` |
| Lista com cara antiga (3 linhas + seta) | 2 linhas, distância à direita, sem seta. Com relato: estado na cor + idade. Sem relato: categoria · bairro em tom neutro | `LiveVenueRow.tsx` |
| Pin → cartão → ficha sem continuidade | Cartão do lugar sobe da base (Appear "up") e reanima ao trocar de lugar; com "reduzir movimento", só aparece | `index.tsx` |
| "+" magenta disputava com "Contar"/"Tô aqui" | "+" grafite com aro (48 px); o rosa fica só na ação principal da tela | `FloatingTabBar.tsx` |
| Barra de abas fora do R0 e com problema de a11y | `tablist` + abas com estado; rótulo na variante `small` (12 px, antes 11 solto); anel de foco | `FloatingTabBar.tsx` |
| `index.tsx` com 541 linhas | 438 linhas; saíram `MapTopBar`, `MapSearchField`, `MapFilterChips`, `MapNowBlock` (sem mudar comportamento) | `src/features/explore/` |
| Consulta da área repetida a cada arraste | Cache por área: reaproveita o último resultado se a tela cabe na área já buscada (com folga de 20%), mesmos filtros/origem, menos de 45 s e resultado abaixo do limite de 150. Refresh de 60 s, volta ao app, relato enviado e "tentar de novo" forçam nova leitura | `areaCache.ts`, `useLiveVenues.ts` |
| Contraste: "Cheio" (magenta) 4,4:1 na folha e 4,1:1 nos cartões | Texto de "Cheio" no tema escuro em `#F05AA5` (5,5:1 nos cartões). Ponto e fundo continuam no magenta da marca | `palette.ts` |

Regras preservadas: camada ao vivo acima da base; carrossel só recebe relato válido; nada de lotação inventada; idade do relato sempre visível; alvos ≥ 44 px (área de toque dos pontos pequenos é a do pin, ~30 px, igual ao antes para pins de mapa).

## Testes

| Tipo | Comando | Resultado |
| --- | --- | --- |
| Tipos | `npx tsc --noEmit` | sem erros |
| Regras da tela R1 (atualizado para a divisão) | `node --test scripts/r1-mapa.test.mjs` | 10/10 |
| Regras R1.1 (novo) | `node --test scripts/r1-1-mapa.test.mjs` | 9/9 |
| Cache por área (novo) | `node --experimental-strip-types --test scripts/area-cache.test.mjs` | 6/6 |
| Tokens / componentes / presença | `design-tokens`, `ui-components`, `presence` | 23 / 23 / 15 |
| Navegador, antes × depois | `python3 scripts/lab/r1-1-mapa.py <porta R2a> <porta R1.1>` | ver abaixo |
| Desempenho | `scripts/lab/mapa-desempenho.py` | ver abaixo |

Os três testes novos/alterados entraram no CI.

### Navegador (390 × 844, escuro; build de laboratório)

| Medida | Antes (R2a) | Depois (R1.1) |
| --- | --- | --- |
| Chip | "Agora · 5" | "Agora" |
| Barra de abas | sem tablist, rótulo 11 px | tablist, rótulo 12 px |
| Folha visível sem relato na área | 252 px | 188 px (+64 px de mapa) |
| Pins conhecidos no zoom 12,5 | 22 px com ícone | 10 px sem ícone |
| Pins conhecidos no zoom 14,5 | — | 22 px com ícone |
| Nomes cortados no carrossel | 1 de 5 | 0 de 5 |
| Consultas de área: 6 arrastes curtos | 6–7 (pelo código da R2a: uma por movimento; o build antigo não conta chamadas) | **0** (contado) |
| Depois de 1 arraste longo | +1 | +1 (contado) |
| axe (sérios/críticos) no mapa | aria-required-attr 3, aria-required-parent 4, nested-interactive 1 | aria-required-attr 3, nested-interactive 1 |
| axe na lista | os mesmos + color-contrast 1 | aria-required-attr 3, nested-interactive 1 |

Os dois que sobraram (`aria-required-attr` e `nested-interactive`) vêm do `role="slider"` que o @gorhom/bottom-sheet põe na folha. Já existiam e não são desta entrega; ficam como dívida (ver riscos).

### Desempenho (renderização por software, 1 amostra por linha)

| Lugares | CPU | Pronto (ms) antes → depois | Arrastar fps | Zoom fps |
| --- | --- | --- | --- | --- |
| 69 | 1× | 1751 → 1361 | 21,4 → 25,1 | 47,8 → 53,0 |
| 1.000 | 1× | 1867 → 1758 | 23,1 → 24,3 | 47,8 → 49,1 |
| 3.000 | 1× | 1974 → 1782 | 24,7 → 23,4 | 44,3 → 55,5 |
| 9.000 | 1× | 1966 → 1993 | 21,4 → 25,2 | 52,2 → 53,8 |
| 69 | 4× | 3940–4652 → 4691–5377 (3 amostras cada) | 5,6–7,7 → 6,3–7,5 | ≈ igual |
| 9.000 | 4× | 5451–6017 → 5071–6648 | 2,8–3,7 → 3,7–6,6 | 3,1–7,1 → 3,6–8,7 |

Leitura honesta: arrastar e zoom ficaram iguais ou melhores. **A abertura com CPU 4× lenta ficou de 0,5 a 0,9 s mais lenta com 69 lugares** nas três amostras; com 9.000 não há diferença clara. O bundle cresceu 3,5 KB (não explica). Hipótese: a folha muda de altura quando os relatos chegam; já deixei a altura cheia durante o carregamento, sem melhora clara. Precisa de medição em aparelho real antes de concluir — não foi feito.

## Lugares conhecidos na GPU: avaliação

Decisão: **ficam em HTML por enquanto**. Motivo: hoje são 69 lugares curados (e no máximo 150 por consulta, limite do servidor), e o E1 mediu HTML com 1.000 marcadores a ~7,8 fps contra 16,5 fps na GPU — o gargalo só aparece perto de algumas centenas. A camada de base (milhares) já está na GPU desde o E1.
Gatilho para migrar: quando a consulta ao vivo passar a devolver mais de ~300 lugares conhecidos numa tela, ou quando o lugar importado confirmado entrar nessa camada. O caminho é o mesmo da base: fonte GeoJSON + `circle`/`symbol` com ícones por categoria (sprite), deixando em HTML só os pins **ao vivo** (poucos, com etiqueta rica e pulso).

## Riscos e pendências

- **Preview não validado visualmente** por mim: o domínio da Vercel é bloqueado nesta sessão.
- Sem teste em aparelho físico nem com usuários.
- Abertura possivelmente mais lenta em CPU fraca (acima).
- A folha (@gorhom) gera 2 avisos sérios do axe; corrigir exige trocar o `role="slider"` da alça (patch na biblioteca ou componente próprio).
- A linha da lista perdeu "· N pessoas" e o bairro quando há relato; se fizer falta, volta na 2ª linha.
- O cache por área serve uma tela com dados de até 45 s; o refresh de 60 s e o relato enviado forçam leitura nova, então a idade exibida continua verdadeira (vem do servidor).
