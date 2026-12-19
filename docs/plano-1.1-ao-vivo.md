# FOMO 2.0 · Entrega 1.1 — Ao vivo por lugar (arquitetura)

Status: **em desenvolvimento no fomo-dev** (19/12/2026), branch `fomo2/1.1-ao-vivo` (a partir da 1.0). Produção: nada.

## Feito (19/12)
- Migração `20261220000100_ao_vivo` aplicada só no fomo-dev (9/9 objetos = esperado; 797 objetos, impressão `825932a8…`).
- **Segurança:** 7 funções SECURITY DEFINER antigas (`event_presence`, `founder_spots`, `hall_of_fame`, `hall_showcase`,
  `night_ranking`, `profile_honors`, `venue_credit`) deixam de aceitar anônimo. Nenhuma tela sem conta as usa
  (convite e prévia `api/og.js` leem tabelas). `report_client_error` continua aberta (erro antes do login).
- **Um voto por pessoa:** com cooldown de 30 min e validade de 90, uma pessoa sozinha aparecia como "3 relatos" e
  definia a lotação (mínimo para mostrar = 1 em produção). Agora vale o relato mais recente de cada pessoa;
  `reportsCount` = pessoas, `reportsTotal` = bruto. Vale para mapa, ficha e rolê (uma regra só).
- **Confiança no servidor:** alta (≥3 pessoas, último < 30 min) · média (≥2, < 60 min) · baixa (resto) · nenhuma.
- **`venue_live`** + bloco "Agora" no topo da ficha: lotação, vibe, fila, som, idade, pessoas, confiança explicada,
  aviso "pode ter mudado" a partir de 30 min, linha do tempo só com horas que têm relato, "Contar como está".
- Relatar sem rolê marcado: já existia (`open_venue_night` → `submit_live_report`, ambos exigem os Termos). Não duplicado.
- 451 testes (PGlite e PostgreSQL 17.12), 9 rollbacks exatos, capturas em 390 px.

## Decisões de produto para o dono aprovar ANTES de produção
1. **Um voto por pessoa** (muda números visíveis: "4 relatos" de 2 pessoas passa a ser "2 pessoas").
2. **Faixas de confiança** acima e o texto exibido ("Confiança alta: 3 ou mais pessoas nos últimos 30 min").
3. **Mínimo para mostrar lotação** continua 1 pessoa (produção). Com a confiança visível, manter 1 é aceitável;
   alternativa: 2 pessoas, ao custo de mostrar menos estados no começo (base pequena de usuários).
4. **Abertura animada do logo** (~4,8 s a cada abertura do zero, tocar pula): manter, encurtar para ~1 s ou mostrar só
   na primeira vez. Hoje ela sozinha impede o critério "mapa em até 2 s" (ver `docs/perf-1.0.md`).

## Falta na 1.1
- Amigos lá agora (avatares só de amigos que permitem; contagem dos demais só a partir de 3; modo discreto).
- Proteção extra contra GPS falso: peso menor para contas novas sem check-in verificado (proposta, decisão do dono).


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
