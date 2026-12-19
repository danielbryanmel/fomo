# Release 1.0 Mapa vivo — plano de publicação (atualizado em 19/12/2026, ciclo autônomo)

> **PUBLICADA em 19/12/2026** (19:39–19:56 BRT): banco 785 → 812 objetos, 4 migrações + 16 tags, PR #2 `840ef43` → `main` `40ad843`,
> deploy Vercel `HxVb5j62…` com sucesso. Evidências: `supabase/applied/prod/1.0/README.md`. Desempenho real: relatório diário até 26/12.

PR #2 (`fomo2/1.0-mapa-vivo` → `main`). Nada da 1.0 está em produção. Decisões técnicas e de produto já tomadas (abaixo);
falta só a autorização de publicar.

## O que entra
- Mapa vivo: pins com estado, chips (incluindo as tags Rooftops e Música ao vivo), busca sem acento, cartão do lugar.
- **Abertura do logo só na primeira vez** (`LaunchIntro`, chave `fomo.intro.v1`). Nas aberturas seguintes, o mapa vem direto.
  Na Web, se o storage falhar (ex.: modo privado), a abertura não aparece, para nunca bloquear o mapa.
- Registros de uso (`app_events`) com **recusa em Configurações** ("Ajudar a melhorar o app"): recusar apaga os registros na hora
  e para de registrar. Valores de texto só aceitam identificadores (sem espaço, sem frase).
- Política de Privacidade atualizada (data de 19/12/2026).

## Decisão: Política de Privacidade sem novo aceite dos Termos (fundamentação)
- Os registros de uso se baseiam no **legítimo interesse** (LGPD art. 7º, IX: medir e melhorar o app), não no consentimento.
  O aceite dos Termos não é a base legal desse tratamento, então mudar a versão dele não acrescenta proteção jurídica.
- O legítimo interesse pede três coisas, e as três estão atendidas:
  - **transparência** (art. 10, §2º): a política diz o que é registrado, para quê, a ligação com a conta e o prazo;
  - **dados mínimos** (art. 10, II e art. 6º, III): sem texto de busca, sem coordenadas, só identificadores e números;
    o servidor impõe isso, não só o app;
  - **oposição fácil** (art. 18, §2º): botão em Configurações que apaga na hora.
- O teste de equilíbrio favorece o titular. Os dados não são sensíveis, ficam só 90 dias, são apagados com a conta, ninguém lê
  pelo app, e a finalidade é esperada por quem usa um app.
- Forçar novo aceite travaria a primeira ação de cada pessoa sem nenhum ganho de proteção. Hoje são 0 aceites em produção.
- Comunicar a mudança é boa prática e não exige aceite. Recomendado: aviso único no app ("Atualizamos a Política de Privacidade").
- Revisar se algum dia surgir dado sensível, compartilhamento com terceiros ou publicidade. Nesses casos o consentimento passa a ser necessário.
- Não sou advogado. A análise segue o texto da LGPD e não substitui um parecer jurídico.

## Pré-voo feito em 19/12 às 02:50 (só leitura, produção) — `supabase/applied/prod/1.0/preflight-2026-12-19.json`
- `node scripts/preflight-1.0.mjs check …`: 29 chaves que a 1.0 toca, **0 divergências**; 785 objetos = esperado
  (o comparador passou a contar também permissões por coluna, `gc:`; `gc:profiles` igual no PGlite e em produção).
  Só existem `c:venues` e `live_status`, com o código previsto; os outros 27 ainda não existem.
- Os 16 lugares do arquivo de tags existem e estão ativos em produção (16/16; 69 lugares ativos no total).
- Ensaio completo (`node scripts/dryrun-1.0.mjs`): os 4 passos com `verifyCompact` ok, 773 → 797 → 797 → 797 → 800,
  e os rollbacks 4→3→2→1 voltam exatamente ao retrato inicial. Com o comparador novo: 785 → 809 → 809 → 809 → 812.

## Pré-voo (refazer no dia, só leitura)
- `get_project` (fomo, PostgreSQL 17.12, ACTIVE_HEALTHY), histórico com 41 migrações, `pg_cron` ativo.
- O comparador agora também cobre tabelas do schema `private` (`tp:`). Com `tp:` e `gc:` (permissões por coluna), produção conta **785** objetos:
  os 772 de antes, `tp:venue_night_openers` e 12 tabelas com permissão por coluna. O pré-voo de 19/12 (`c:venues` = `f67ad501372bd6fc`, `live_status` =
  `45fa021bde6c4e2a`) continua valendo, porque as chaves de antes não mudaram.
- Compatível com o app que está no ar: as migrações só acrescentam. `log_app_event` e `live_status` mudam por dentro e
  devolvem o mesmo formato, por isso o banco pode ir antes do app.

## Bloco A — banco de produção (parada automática entre passos)
| Passo | Arquivo | md5 | Objetos | Esperado | Rollback |
|---|---|---|---|---|---|
| 1 | `20261218000100_mapa_vivo.sql` | `ac802e5796294f9badef8ea3cd53d24a` | 26 | `supabase/release/1.0/passo-1-…` | `supabase/rollback/20261218000100_mapa_vivo.rollback.sql` |
| 2 | `20261219000100_app_events_map_ready.sql` | `bf2460fd3d53c39ec969be95cc790f02` | 1 | `passo-2-…` | `…app_events_map_ready.rollback.sql` |
| 3 | `20261219000200_venues_live_perf.sql` | `15a704888c611d7f57c6d4856e2440a4` | 1 | `passo-3-…` | `…venues_live_perf.rollback.sql` |
| 4 | `20261219000300_app_events_optout.sql` | `efa4b52746ccc6a0bfc62ab574cd7425` | 4 | `passo-4-…` | `…app_events_optout.rollback.sql` |
| 5 | dados: `supabase/data/venue-tags-1.0.sql` | `8288a895e55547ef1ba562809ee03eec` | 16 linhas de `venues.tags` | 7 rooftops, 9 música ao vivo (`docs/tags-1.0.md`) | `update venues set tags = '{}'` nos mesmos 16 |

Total: 785 → 812 objetos (27 novos; os outros 5 são alterações). Cada passo segue a mesma sequência:
1. `get_project`.
2. `--compact-sql` antes.
3. `apply_migration` com o arquivo original.
4. `--compact-sql` depois.
5. `--verify-compact`, que precisa terminar com código 0.
6. `migration-history.json` com a versão e o md5.

## Bloco B — app
6. Merge do PR #2 no commit aprovado → deploy da Vercel → CI e status do commit verdes.
7. Pacote publicado: só o Supabase de produção, 0 referência ao fomo-dev, 0 segredos, o commit do merge, a chave `fomo.intro.v1` presente.
8. Teste em transação desfeita, com conta sintética e ROLLBACK:
   - `venues_live_in_bounds` (69 lugares, chips Rooftops e Música ao vivo, busca sem acento, nenhuma identidade);
   - `log_app_event` (descarta coordenadas e frases);
   - `set_usage_metrics(false)` apaga os registros;
   - anônimo recusado.
9. Medição real em 4G: `map_ready` com `ms` e contexto (`source` web_cold/web_nav, `state` first_open/repeat/hidden,
   `step` = tipo de rede). Relatório: `scripts/perf/map-ready-report.sql` (testado com dados sintéticos de valor conhecido). Meta: mediana ≤ 2 s e p90 ≤ 3 s em `web_cold`, ao longo de 7 dias:
   `select count(*), percentile_cont(0.5) within group (order by (props->>'ms')::int) p50,
   percentile_cont(0.9) within group (order by (props->>'ms')::int) p90 from app_events where name = 'map_ready'
   and props->>'source' = 'web_cold' and created_at > now() - interval '7 days';`

## Evidências desta rodada (fomo-dev / repositório)
- Banco:
  - 435 testes no PGlite, 0 falhas, incluindo 7 novos de recusa e do filtro de valores;
  - PostgreSQL 17.12: ver o relatório do ciclo;
  - 4 rollbacks exatos (`scripts/rollback.test.mjs`), comparador e manifesto ok, `tsc` limpo.
- Desempenho: `docs/perf-1.0.md`, seção "pins VISÍVEIS". Aberturas seguintes: mediana de 1,78 s no celular médio.
- Tags: `docs/tags-1.0.md`. São 16 lugares, com +Villa Country; 4 lugares ficaram de fora por falta de fonte atual.

## Rollback
- App: Vercel → Promote do deploy da 0.2c (`main` `1c7b187`, deploy `E2kdQWKp…`).
- Banco: os arquivos acima na ordem inversa (4 → 3 → 2 → 1), cada um com autorização própria.
  - O rollback da `mapa_vivo` apaga `app_events` (que guarda só métricas) e as tags.
  - O rollback da `optout` perde as recusas gravadas. Antes de rodá-lo, desligar a coleta no app.
