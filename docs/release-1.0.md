# Release 1.0 Mapa vivo — plano de publicação (preparado em 19/12/2026, depois da 0.2c)

PR #2 (`fomo2/1.0-mapa-vivo` → `main`). Nada aplicado em produção ainda.

## Pré-voo já feito (19/12, só leitura, produção)
- Produção = estado simulado antes da 1.0: 772 objetos; dos 26 objetos da `mapa_vivo`, os 2 que já existem
  (`c:venues`, `live_status`) têm exatamente o código previsto e os outros 24 ainda não existem. `pg_cron` ativo.
- Compatível com o app que está no ar: as migrações só ACRESCENTAM (tabelas, colunas com padrão, funções novas);
  `live_status` muda por dentro mas devolve o mesmo formato (testado). Por isso o banco pode ir antes do app.
- Regressão: 428 testes do banco (PGlite e PostgreSQL 17.12), 24 de comparador/rollback (os 3 rollbacks voltam o
  schema exato), 5 de frescor, `tsc` limpo, CI verde. Escala: 10 mil lugares / 60 mil relatos em 61 ms.

## Bloco A — banco de produção (parada automática entre passos)
| Passo | Arquivo | Objetos | Esperado | Rollback |
|---|---|---|---|---|
| 1 | `20261218000100_mapa_vivo.sql` | +24, 2 alterados | `supabase/release/1.0/passo-1-…` | `supabase/rollback/20261218000100_mapa_vivo.rollback.sql` |
| 2 | `20261219000100_app_events_map_ready.sql` | 1 | `passo-2-…` | `…app_events_map_ready.rollback.sql` |
| 3 | `20261219000200_venues_live_perf.sql` | 1 | `passo-3-…` | `…venues_live_perf.rollback.sql` |
| 4 | dados: `supabase/data/venue-tags-1.0.sql` (só depois da sua revisão) | 15 linhas de `venues.tags` | 7 rooftops, 8 música ao vivo | `update venues set tags = '{}' where …` (mesma lista) |

Cada passo: `get_project` (fomo, 17.12) → `--compact-sql` antes → `apply_migration` do arquivo original →
`--compact-sql` depois → `--verify-compact` código 0 → `migration-history.json` com versão e md5 aplicado.

## Bloco B — app
5. Merge do PR #2 (commit que você aprovar) → deploy da Vercel.
6. Pacote publicado buscado de fora: só Supabase de produção, 0 referência ao fomo-dev, 0 segredos, commit do merge.
7. Teste em transação desfeita (conta sintética, ROLLBACK): `venues_live_in_bounds` (69 lugares, chips, busca sem
   acento, nenhuma identidade), `log_app_event` (descarta coordenadas), anônimo recusado.
8. Medição REAL de 4G: a partir do deploy, cada abertura grava `map_ready` com `ms` desde o início da navegação.
   Painel (só leitura): `select count(*), percentile_cont(0.5) within group (order by (props->>'ms')::int) p50,
   percentile_cont(0.9) within group (order by (props->>'ms')::int) p90 from app_events where name = 'map_ready'
   and props->>'source' = 'web_cold' and created_at > now() - interval '7 days';`

## Rollback
- App: Vercel → Promote do deploy da 0.2c (`main` `1c7b187`, deploy `E2kdQWKp…`).
- Banco: arquivos acima na ordem inversa (3 → 2 → 1), cada um com sua autorização. O rollback da `mapa_vivo`
  apaga `app_events` (só métricas) e as tags dos lugares.

## Decisões suas antes da publicação
1. **Política de Privacidade:** o texto atual não cobre os registros de uso. Proposta no PR #2 (`src/app/legal.tsx`):
   o que é registrado (ações no app e tempo de carregamento, ligados à conta, sem texto de busca e sem localização),
   para que (medir e melhorar) e por quanto tempo (90 dias, ou na hora ao excluir a conta). Decidir se isso exige
   nova versão dos Termos (todos aceitam de novo) ou só atualização do texto.
2. **Tags:** as 15 propostas, todas confirmadas por fontes (inclusive A Balsa, High Line e Bar Templo).
3. **Abertura animada (~4,8 s):** sem mudar, o critério "mapa em até 2 s" não passa para quem abre o app do zero.
