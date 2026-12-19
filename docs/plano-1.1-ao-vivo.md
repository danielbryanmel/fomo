# FOMO 2.0 · Entrega 1.1 — Ao vivo por lugar (arquitetura)

Status: **arquitetura** (17/12/2026). Começa depois da 1.0 (mesma base: `private.live_summary`, frescor do servidor).

## Princípio
Uma regra só de agregação (`private.live_summary`) e uma regra só de frescor (`src/features/live/freshness.ts`,
limites vindos do servidor). A ficha do lugar só mostra o que existe: sem relato válido, o bloco diz isso e convida a contar.

## Banco (1 migração, aprovação própria)
- `venue_live(p_venue uuid)` (leitura, authenticated): `live_summary` das noites do lugar + linha do tempo por hora
  (12 h, mesma regra de demo/inativo) + `confidence` calculada no servidor:
  `alta` = ≥3 relatos e último < 30 min; `media` = ≥2 relatos ou último 30–60 min; `baixa` = 1 relato ou 60–90 min;
  `nenhuma` = sem relato válido. Nunca devolve quem relatou.
- **Relatar sem rolê marcado**: `submit_live_report_venue(p_venue, …)` = wrapper que abre/usa a noite do lugar
  (`private.open_venue_night__impl`) e chama a regra atual de relato (distância, cooldown, limite diário) — continua
  na lista `GATED_RPC` (exige aceite). Sem lógica nova de validação.
- **Amigos lá agora**: `venue_friends_now(p_venue)` só devolve amigos mútuos com check-in de visibilidade `friends`/
  `public` e não-discretos (`set_discreet_mode`); contagem dos demais só a partir de 3 (mesma regra do mapa).

## App
- Bloco "Agora" no topo de `src/app/venue/[id].tsx`: lotação, vibe, fila, música (rótulos de `config/live.ts`),
  "há X min", nº de relatos, grau de confiança, aviso "pode ter mudado" quando `aging` (30–90 min) e
  "Sem relato agora · seja o primeiro" quando `none`. Recalcula a cada 30 s (mesmo hook de frescor).
- Linha do tempo da noite (barras por hora, só horas com relato; sem barras inventadas).
- "Contar como está" direto na ficha (sem precisar de rolê), "Amigos lá agora" (avatares só de quem permite).

## Critérios de aceite (5)
1. Bloco Agora com lotação, vibe, fila e música vindos só de relatos válidos.
2. Linha do tempo da noite sem horas inventadas.
3. Aviso de possível desatualização a partir de 30 min e sumiço como "agora" aos 90 min (app aberto por horas).
4. Grau de confiança calculado no servidor e explicado em uma linha.
5. Amigos lá agora respeitando visibilidade, modo discreto e o limite de 3 para contagens.

## Testes previstos
PGlite + PG17: confiança nas faixas, relato por lugar respeitando cooldown/distância/termos, amigos x não amigos x
discretos, demo fora. App: `tsc`, testes de frescor, capturas 390 px (com relato recente, envelhecendo, vazio).

Esforço: ~2,5 dias.
