# FOMO 2.0 · Entrega 1.0 — Mapa vivo (preparação)

Status: **especificação** (15/12/2026). Nada implementado nem aplicado. Começa depois do fechamento da 0.2.

## Objetivo (do documento mestre)

O mapa é a tela inicial e a experiência principal. A 1.0 muda o foco de "rolês" para **lugares**, e cada lugar
mostra **como está agora**. O FOMO não é um catálogo: o diferencial é a informação ao vivo, com data, quantidade de
relatos e transparência ("Seja o primeiro a contar como está").

## Como funciona hoje (base que já existe)

- Mapa (`src/app/(tabs)/index.tsx`): pins de **rolês** (`events_in_bounds`). Lugares aparecem só numa lista secundária
  ("Lugares por aqui", leitura direta da tabela `venues`).
- Ao vivo é **por rolê**: `live_reports.event_id` → `live_status(event)` (peso por reputação, validade de 90 min,
  mínimo de relatos configurável, linha do tempo da noite).
- Lugar sem rolê ganha uma "noite" na hora (`open_venue_night`): rolê aprovado de agora até +6 h, ligado ao lugar.
  Ou seja: todo relato num lugar já cai num rolê com `venue_id` (ou a ~120 m dele).
- Tipos de lugar: `venues.kind` = bar, balada, samba, pub, casa_de_show, ponto.

## O que muda na tela

1. **Pins de lugar com estado ao vivo**: cor e rótulo por lotação (Vazio, Tranquilo, Cheio, Lotado) + idade
   ("há 12 min"). Sem relato válido: pin neutro "Sem relato agora". Quanto mais velho o relato, mais apagado o pin.
2. **Chips da taxonomia inicial**: Bares · Baladas · Samba · Shows · Música ao vivo · Rooftops
   (restaurantes e cafés ficam para depois, conforme decidido).
3. **Busca de lugares** por nome ou bairro, sem depender de acento; resultados com ao vivo primeiro, depois distância.
4. **Folha "Agora"**: lugares com relato válido no topo; os demais com "Seja o primeiro a contar como está".
5. **Cartão ao tocar no pin**: tipo, bairro, distância, estado ao vivo (n relatos · última atualização) e botões
   Ver lugar · Como chegar · Contar como está (este último passa pelo aceite dos Termos da 0.2).
6. Rolês continuam no mapa, mas como camada secundária (toggle "Rolês marcados").

## Banco (cada migração com aprovação, testada em PGlite e PG17, `--verify` em produção)

- `venues.tags text[]` com vocabulário controlado (`rooftop`, `musica_ao_vivo`, `samba`, `show`…) e check por
  função; índice GIN. Categoria do chip = `kind` OU tag.
- RPC de leitura `venues_live_in_bounds(norte, sul, leste, oeste, origem, filtro, busca, limite)`:
  lugares ativos da área + resumo ao vivo agregado dos relatos válidos das noites daquele lugar (mesma regra de peso,
  validade e mínimo do `live_status`), `reports_count`, `last_report_at`, `checkins_now` (só número, nunca quem).
  SECURITY DEFINER, `search_path` vazio, leitura para anon e authenticated, sem identidade de ninguém.
- Busca sem acento com `private.unaccent_text` (já existe) e índice de expressão.
- Instrumentação mínima `app_events` (via RPC, sem coordenadas, 90 dias, apagada por pg_cron): busca, ficha aberta,
  lugar salvo, como chegar, check-in iniciado/concluído, relato enviado, interação com ao vivo.
- **Dados**: tags dos 69 lugares curados = alteração de dados em produção → lista para revisão do dono antes.

## Arquivos previstos

`src/app/(tabs)/index.tsx`, `src/features/explore/useExploreMap.ts`, `src/features/explore/FilterSheet.tsx`,
`src/components/map/ExploreMap.web.tsx`, `src/components/map/MapPin.tsx`, `src/features/venues/labels.ts`,
novos `src/features/venues/VenuePeekCard.tsx` e `src/components/live/LiveAgeLabel.tsx`,
`src/repositories/{types.ts, supabase/venues.ts, mock/venuesData.ts}`, 2–3 migrações, testes em `supabase/tests/run.mjs`.

## Critérios de aceite

- Abrir o app mostra lugares com estado ao vivo em até 2 s em 4G.
- Relato fora da validade nunca aparece como "agora"; a idade do dado está sempre visível.
- Filtros e busca funcionam com e sem acento.
- Nenhuma tela ou resposta expõe quem fez check-in ou relato.
- Lugares inativos e perfis de demonstração ficam fora.
- Nenhuma regressão: 382+ testes, `tsc`, CI.

## Testes previstos

Banco: agregação por lugar, validade, mínimo de relatos, privacidade (nenhum id de pessoa no retorno), filtros,
busca com acento, anon × authenticated, lugar inativo. App: `tsc`, build mock com capturas em 390 px (mapa, busca,
cartão, vazio), teste funcional **só no fomo-dev** (Preview isolado).

## Esforço

3 a 4 dias de desenvolvimento + revisão das tags + aplicações aprovadas uma a uma.

## Logo depois (1.1 — ao vivo por lugar)

Bloco "Agora" no topo da página do lugar (lotação, vibe, fila, música, linha do tempo, amigos lá agora), relatar sem
rolê marcado, aviso "pode ter mudado" após 90 min, grau de confiança, "Pergunta pra galera".
