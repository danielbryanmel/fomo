# R5 · Feed "Agora"

Branch `fomo2/r5-feed-agora`, a partir de `fomo2/visual-ajustes` (#22). **Por que dessa base:** o Feed já foi tocado por A11y (#19) e Visual (#22); partir de antes criaria conflito certo. É irmã do R6 (Perfil), não empilhada sobre ele. Sem banco, sem migração.

Protótipo de referência: canvas "Redesign premium (24/12)", pranchas **V2Feed** ("Agora": amigos na rua → mais cheio perto → como está) e **Feed** (v1). A implementação segue a hierarquia do protótipo; ficaram de fora as partes que dependem de dado que não existe (listas, "Sua semana").

## Antes → depois

| Antes | Depois |
| --- | --- |
| Topo: banner rosa da retrospectiva, "Ontem à noite · top 3", sugestões com "Seguir", e só então posts | Topo: **Agora** — amigos na rua → mais movimentado perto → como está em outros lugares; depois stories e posts |
| Ranking, retrospectiva e sugestões dominando | Movidos para o fim do feed (continuam existindo) |
| Sem relato: nada no topo; o feed parecia um ranking | Sem relato: "Mapa quieto por enquanto" + **Tô aqui** (mesmo texto do mapa vazio) |

## De onde vem cada dado (nada inventado)

| Bloco | Fonte | Regra |
| --- | --- | --- |
| Como está | `venues_live_in_bounds` (o mesmo do mapa, com cache por área) | só relato válido; idade sempre visível |
| Mais movimentado perto | idem | só se for **fresco e Cheio/Lotado**; "Tranquilo" ou envelhecendo nunca viram destaque |
| Amigos na rua | `venue_friends_now` nos 5 lugares mais movimentados (função existente, que já respeita a visibilidade do check-in) | uma pessoa aparece num lugar só (o check-in mais recente) |
| Região | localização (se a pessoa já liberou) ou bairro escolhido; senão, centro de SP | não pede localização ao abrir o Feed |

Limite conhecido: amigos só aparecem em lugares **com relato**. Amigos num lugar sem relato precisam de uma função por área (`friends_out_in_bounds`), que exige migração e revisão de privacidade — fica para depois.

`useLiveVenues` ganhou `{ measure: false }` para o Feed não registrar `map_ready` (a métrica de abertura do mapa).

## Testes

- `scripts/feed-agora.test.mjs` (5, no CI): ordem; destaque só com movimento real; amigos sem repetição; o Feed mostra "Agora" antes de stories e posts, com ranking/retrospectiva/sugestões no fim; FeedNow usa dados reais, não mede `map_ready` e mostra o vazio com "Tô aqui".
- Navegador (`scripts/lab/feed-agora.py`): 390 escuro/claro, 1280 e área sem relato; axe sem violação séria nos quatro.
- No modo demonstração, o mock devolve os mesmos 2 amigos em todo lugar cheio; a regra "uma pessoa, um lugar" resolveu isso na tela.

## Critérios de aprovação

1. Abrindo o Feed numa sexta à noite, a primeira coisa visível é o que está acontecendo (ou o convite, se nada estiver).
2. Nenhum bloco do topo mostra XP, nível, ranking ou retrospectiva.
3. "Mais movimentado" só aparece com Cheio/Lotado fresco.
4. Tocar em qualquer item abre a ficha do lugar.
