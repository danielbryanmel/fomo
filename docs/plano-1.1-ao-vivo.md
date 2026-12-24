# FOMO 2.0 · Entrega 1.1 — Ao vivo por lugar (arquitetura)

Status: **concluída no fomo-dev** (19/12/2026; 5/5 critérios testados), branch `fomo2/1.1-ao-vivo` (a partir da 1.0). Produção: nada.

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

## Ciclo autônomo de 19/12 (decisões tomadas, testadas e documentadas)

### Decisões de produto (revisadas contra os testes)
1. **Um voto por pessoa: mantido.** Sem isso, uma pessoa sozinha vira "3 relatos" e domina a lotação (teste
   "1.1 confiável"). O número exibido passa a ser **pessoas**, que é o que o usuário entende.
2. **Confiança no servidor: mantida**, com as faixas alta (≥3 pessoas e último relato com menos de 30 min), média
   (≥2 pessoas e menos de 60 min) e baixa (o resto). Os textos de cada faixa foram reescritos; o da baixa ficou
   "Confiança baixa: só 1 pessoa contou ou o relato já tem mais de 1 h".
3. **Mínimo para mostrar lotação = 1 pessoa**, como em produção. A primeira pessoa que conta já é útil numa base pequena,
   e uma confirmação única nunca passa de confiança baixa, e isso aparece escrito na tela. Com 2 pessoas como mínimo,
   o mapa ficaria vazio na maior parte das noites.
4. **Abertura do logo:** só na primeira vez (entregue na 1.0).

### Amigos lá agora (critério 5) — `20261220000200_amigos_agora`
- **Presença verdadeira e temporal.** Uma regra só (`private.venue_presence`) decide quem está no lugar:
  - vale só o check-in mais recente da pessoa, então quem foi para outro lugar sai deste;
  - vale por 3 h ou até a pessoa tocar **"Saí"** (`leave_venue`, nova coluna `check_ins.left_at`);
  - a noite precisa estar no horário;
  - contas de demonstração ficam fora.
- **Quem aparece com nome:** só amigos mútuos, sem bloqueio de nenhum dos lados, com check-in visível, ou seja,
  não anônimo, fora do modo discreto e depois do "mostrar só depois".
  - Devolve só `id`, `@`, nome, foto e "há X min". Nada de localização.
- **Os demais:** só a contagem, a partir de 3 pessoas. Assim ninguém é identificado por exclusão.
  - Anônimos entram na conta, como já entravam na lotação.
- **Seguidor ou visitante:** seguidor que não é amigo mútuo não vê nome. Visitante sem conta não chama nada (401).
- **Atualização sem reiniciar:** a ficha recarrega a cada 60 s, ao voltar para a tela (depois de um check-in ou relato)
  e quando o app volta ao primeiro plano. A idade é recalculada a cada 30 s no relógio do servidor.
- `venue_live.checkinsNow` passou a usar a mesma presença. Antes eram 6 h, sem "Saí" e com duplicação entre lugares.
- **Manipulação:** o check-in continua exigindo os Termos, tem limite de 10 por 24 h e um por rolê (índice único).
  Duplicar o check-in não duplica a presença, e ninguém encerra a presença de outra pessoa.
- **Testes permanentes (22):**
  - presença: expirada, duplicada entre lugares, repetida ou simultânea, "Saí", novo check-in depois de sair;
  - quem aparece: amigo, não amigo, seguidor só de um lado, bloqueado, anônimo, modo discreto, "mostrar só depois";
  - acesso: conta sem aceite, anônimo sem conta, função interna fechada;
  - contagem e saída: limite de 3, só campos públicos, venue_live coerente, lugar inativo.
- **fomo-dev real:** teste de ponta a ponta em transação desfeita com as contas de teste. O check-in com aceite em dia
  aparece para o amigo, não aparece para quem não é amigo e some depois do "Saí". Nada persistiu (conferido depois).

### Revisão de segurança (funções antigas, permissões, SECURITY DEFINER, RLS)
Auditoria automática no fomo-dev:
- **anon executa** só `report_client_error` (erro antes do login) e `unaccent_text`.
- **SECURITY DEFINER:** todas as funções de `public` e `private` têm `search_path` fixo.
- **RLS:** todas as tabelas de `public` e `private` estão com RLS ligado.
- **Corrigido** (`20261220000300_private_exec_hardening`): 4 funções internas (`dispatch_push` e 3 de gatilho)
  eram executáveis por anon e authenticated por herança de PUBLIC. Agora não são mais. Os gatilhos continuam
  funcionando (testes de push e convite passam).
- **Pendente (pré-existente, plano para a 1.2):** visitante sem conta lê todas as colunas de `profiles`, entre elas
  `discreet_mode`, `is_moderator`, `invited_by` e `default_checkin_visibility`, e lê check-ins públicos.
  - Não fechado agora: telas abertas sem login (post compartilhado, convite) pedem `profiles(*)` e quebrariam
    com permissão por coluna.
  - Correção: trocar `*` por colunas explícitas nas consultas do app e liberar para anon só id, @, nome, foto e nível.
  - Esforço: cerca de meio dia, com teste das telas sem login.
- `event_friends` devolve o perfil inteiro de amigos (o mesmo problema, só que para amigos). Vai na mesma correção.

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
