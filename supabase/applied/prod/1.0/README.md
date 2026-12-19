# 1.0 Mapa Vivo — aplicada em produção em 19/12/2026 (19:39–19:56, horário de Brasília)

Autorização do dono: 19/12 às 19:37, commit `840ef43` do PR #2, projeto `eecdustglctcjirfbsrr` (fomo, PostgreSQL 17.12, ACTIVE_HEALTHY).
Antes de começar: 41 migrações, a última `20261219044925`; 16 perfis, 69 lugares ativos, 71 rolês, 18 check-ins, 53 relatos.

## Bloco A — banco
Os retratos de cada passo vigiam as mesmas 30 chaves da release (o SQL do pré-voo). Verificação: `node scripts/verify-step.mjs antes depois passo.expected.json`.
O verificador confere três coisas: o esperado do passo, o resto do schema igual e nenhuma chave vigiada de fora do passo mudando.

| Passo | Arquivo | Versão em produção | md5 aplicado | md5 do arquivo | Objetos | Verificação |
|---|---|---|---|---|---|---|
| 1 | `20261218000100_mapa_vivo.sql` | `20261219223925` | `ac802e57…` | igual | 785 → 809 | ok, 26/26, resto igual |
| 2 | `20261219000100_app_events_map_ready.sql` | `20261219224011` | `5eb71e8e…` | `bf2460fd…` (ver nota) | 809 → 809 | ok, 1/1, resto igual |
| 3 | `20261219000200_venues_live_perf.sql` | `20261219224117` | `15a70488…` | igual | 809 → 809 | ok, 1/1, resto igual |
| 4 | `20261219000300_app_events_optout.sql` | `20261219224342` | `efa4b527…` | igual | 809 → 812 | ok, 4/4, resto igual |
| 5 | dados: `supabase/data/venue-tags-1.0.sql` | — | — | `8288a895…` | — | 16 linhas (7 rooftops, 9 música ao vivo); antes: 0 lugares com tag |

O resto do schema (`rest`) ficou igual do começo ao fim: `50c4455d5253124cc2a9b257ab6c94b3`.

**Nota do passo 2:** o arquivo do repositório termina com uma linha em branco a mais (`end $$;\n\n`). Produção registrou o mesmo
SQL com uma única quebra de linha no fim (`5eb71e8e…` = md5 do arquivo com o final normalizado, conferido). O conteúdo é idêntico.
O retrato do schema confirma a função exatamente igual ao esperado. `sqlChecksums` passou a aceitar essa terceira forma, com teste.

Passo 5: rodou dentro de um bloco que exigia 0 tags antes e exatamente 16 linhas afetadas; qualquer outra contagem desfaria tudo.
Depois: a limpeza diária `fomo_purge_app_events` ficou agendada (`23 4 * * *`). As contagens de dados reais não mudaram.

## Bloco B — app
- O PR #2 estava em `840ef43` (CI e Vercel verdes); saiu de rascunho e teve o merge feito com o sha travado.
  O merge virou o commit `40ad843` na `main`.
- CI da `main` com sucesso; deploy de produção da Vercel com sucesso (`HxVb5j62qHJq2utCgDFUCAYnUH8e`).
- **Pacote publicado** (fomo-ten-tau.vercel.app, 48 arquivos JS baixados pelo fomo-dev):
  - só o Supabase de produção (`eecdustglctcjirfbsrr`) e uma única chave publicável;
  - 0 referências ao fomo-dev;
  - 0 JWT, 0 `service_role`, 0 chave secreta. A única ocorrência de `sb_secret_` é o teste de prefixo da biblioteca supabase-js;
  - VAPID só a pública;
  - presentes: o commit `40ad843`, a chave da abertura `fomo.intro.v1`, `map_ready` com `web_cold`, o botão
    "Ajudar a melhorar o app" e a Política com o legítimo interesse e a data de 19 de dezembro de 2026.

## Teste funcional em produção
Rodou numa transação que terminou em erro de propósito, com 2 contas sintéticas. Nada foi gravado: conferido depois, 0 contas de
teste e as mesmas contagens.

| Verificação | Resultado |
|---|---|
| Mapa da Grande SP | 69 pins |
| Rooftops / Música ao vivo / Bares | 7 / 9 / 35 |
| Busca "borogodo" (sem acento) | Ó do Borogodó |
| Busca "Itália" | Terraço Itália |
| Identidade no mapa | nenhuma (`user_id`, `username`, `avatar`, `created_by` ausentes) |
| Noite aberta + relato com aceite | `accepted: true` |
| Pin do Bar Brahma | ao vivo (lotação 3, "bombando", fila curta, 1 relato) |
| `live_status` | 1 relato |
| `map_ready` | gravado só com ms, source, state e step; a frase e a coordenada foram descartadas |
| Recusa dos registros | 0 registros depois; nada novo é gravado |
| Conta sem aceite dos Termos | relato recusado com `terms_required`; o mapa continua legível |
| Conta lendo `app_events` direto | recusada (42501) |
| Anônimo no mapa e no `log_app_event` | recusado (42501) |

## Não validado nesta etapa
- **Tela publicada:** não foi aberta num navegador. Não declaro a tela validada.
  - Telas testadas no build de demonstração, em 390 px e 1280 px.
  - API e pacote publicado testados de verdade.
- **Desempenho real:** sem uso real até agora (nenhum acesso de usuário desde o deploy).
  - Relatório diário automático por 7 dias (`scripts/perf/map-ready-report.sql`).
