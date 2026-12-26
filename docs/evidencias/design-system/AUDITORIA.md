# Design system — auditoria (24/12)

Medido sobre a cadeia até #22 (R0 → … → Visual), arquivos `.tsx` fora de `src/theme` e do catálogo.

| Medida | Hoje | Observação |
| --- | --- | --- |
| Tamanho de letra solto (`fontSize: N`) | 63 em 45 arquivos | 1–3 por arquivo; maiores: story, recap, memórias, pins do mapa nativo |
| Raio solto (`borderRadius: N`) | 67 em 49 arquivos | maioria em telas da fase anterior (mensagens, grupos, retrospectiva) |
| Cor solta (hex/rgba) | 65 | **justificada** em story, câmera e mapa (sempre escuro sobre foto/mapa); o resto é dívida |
| `hitSlop` | 22 | **não existe na web**; cada um é um alvo que pode ter menos de 44 px |
| `Pressable` direto | 98 | sem o anel de foco nem o estado pressionado do R0 em boa parte |

## Componentes duplicados ou sobrepostos

| Grupo | Componentes | Recomendação |
| --- | --- | --- |
| Pins | `MapPin`, `VenuePin`, `LiveVenuePin` (nativo) × pins CSS em `ExploreMap.web.tsx` | O web é a referência (R1/R1.1). Unificar quando o app nativo voltar a ser alvo |
| Estado ao vivo | `CrowdPill`, `HeatMeter`, `ThermoBars`, `LiveStatusCard`, `StatTile` | Ficha (R3) e cartão usam `heatScale` direto; `LiveStatusCard`/`StatTile` só no rolê (evento). Alinhar o rolê à ficha R3 |
| Linhas de lugar | `LiveVenueRow` (mapa/feed), linha de "Quero ir" (R4), `PlacesList` (perfil) | Mesma anatomia (ícone 36–40 + 2 linhas); extrair `PlaceRow` quando os três estiverem mesclados |
| Botões de ícone | `IconButton` (plain/filled/glass) + vários `Pressable` com ícone e `hitSlop` | Trocar os `Pressable`+`hitSlop` por `IconButton` (44 px, foco, pressionado) |

## O que esta branch faz

- `scripts/ds-catraca.test.mjs` (no CI): os quatro números acima **só podem diminuir**. Cada entrega que toca uma tela abaixa a linha de base. É o jeito mensurável de convergir sem uma refatoração grande de uma vez (que mexeria em 50 telas sem teste visual de cada uma).

## Próximo passo sugerido

Uma passada por tela da fase anterior (mensagens, grupos, story, retrospectiva, configurações) trocando `Pressable`+`hitSlop` por `IconButton` e valores soltos por tokens, com varredura (`scripts/lab/varredura.py`) antes/depois em cada uma.
