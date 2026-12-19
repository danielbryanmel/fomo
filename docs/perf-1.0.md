# 1.0 Mapa vivo — desempenho (19/12/2026)

Separação obrigatória: **simulado** (este documento) × **medido de verdade** (evento `map_ready`, só depois de publicar).

## Servidor — medido (PostgreSQL 17)
| Cenário | Antes (`mapa_vivo`) | Depois (`venues_live_perf`) |
|---|---|---|
| fomo-dev real, 69 lugares, Grande SP | 25 ms | — (mesma ordem) |
| 10.073 lugares · 3.051 noites · 60.011 relatos, Grande SP (150) | 1.453 ms | **61 ms** |
| idem, bairro (zoom 15) | 15 ms | 6 ms |
| idem, Grande SP + chip | 518 ms | 31 ms |
| idem, Grande SP + busca | 357 ms | 101 ms |
Resposta: 20–61 KB de JSON (~6–12 KB comprimido). Script: `scripts/perf/scale-mapa-vivo.mjs`.

## App Web — SIMULADO (Chrome com limite de rede e CPU, 390×844)
Build de demonstração servido com gzip e cache imutável (como a Vercel). O mapa base (openfreemap) não carrega neste
ambiente (rede bloqueada), então não entra no tempo. Métrica: do início da navegação até o primeiro pin de lugar.

| Rede | CPU | 1ª visita | Volta (cache) |
|---|---|---|---|
| 4G típico (9 Mbps, RTT 60 ms) | rápida (1×) | 2,9 s | 1,6 s |
| 4G típico | celular médio (4×) | 4,7 s | 3,2 s |
| 4G ruim (1,6 Mbps, RTT 150 ms) | rápida (1×) | 7,9 s | 1,6 s |
| 4G ruim | celular médio (4×) | 9,4 s | 2,6 s |
Sem limite de rede, celular médio, com cache: pins em 1,2 s.

Feito nesta rodada:
- Ícones um a um (`scripts/babel/lucide-per-icon.js`): JS 6.549 → 4.432 KB brutos (−32%), 1.355 → 1.143 KB comprimidos.
- Primeira consulta do mapa sem a espera de 250 ms (só as seguintes esperam).

**(Rodada anterior, com abertura do logo em toda abertura) Critério 1 NÃO atingido** — ver rodada nova abaixo.
Gargalos, em ordem: (1) abertura animada do logo cobre a tela ~4,8 s a cada abertura do zero (decisão de produto);
(2) CPU interpretando ~4,4 MB de JS (expo-router 1,2 MB, maplibre 1,1 MB, reanimated 0,7 MB, react-dom 0,6 MB de fonte);
(3) download de 1,1 MB comprimido na 1ª visita.


## Abrir o app → pins VISÍVEIS (19/12, depois de "abertura só na primeira vez") — SIMULADO
Script: `scripts/perf/open-to-pins.mjs` (7 repetições por cenário; dados brutos em `docs/perf-1.0-open-to-pins.json`).
"Visível" = há pin no DOM e nenhuma abertura do logo cobrindo a tela. Build de demonstração com gzip e cache imutável
(como a Vercel); a consulta do mapa é simulada com a latência real esperada (4G típico: 360 ms = DNS+TCP+TLS 3 RTT +
preflight + POST + 61 ms de servidor; 4G ruim: 810 ms). Celular médio = CPU 4× mais lenta, 390×844.

| Cenário | Rede | CPU | Pins | Mediana | p90 |
|---|---|---|---|---|---|
| Primeira abertura (sem cache, abertura do logo) | 4G típico | 4x | 31 | 6.76 s | 6.78 s |
| Aberturas seguintes, cache quente | 4G típico | 4x | 28 | 1.78 s | 2.65 s |
| Aberturas seguintes, cache quente, CPU rápida | 4G típico | 1x | 28 | 0.96 s | 1.11 s |
| Aberturas seguintes, cache vazio (pós-atualização) | 4G típico | 4x | 28 | 3.48 s | 3.69 s |
| 4G ruim, cache quente | 4G ruim | 4x | 31 | 3.06 s | 3.26 s |
| Área densa (150 lugares), cache quente | 4G típico | 4x | 110 | 2.00 s | 2.19 s |
| Retorno ao app (voltar para a aba) | 4G típico | 4x | 28 | 1.81 s | 1.84 s |

Leitura:
- **Aberturas seguintes (o caso que se repete todo dia): mediana 1,78 s no celular médio e 0,96 s em CPU rápida → dentro de 2 s.**
  O p90 de 2,65 s vem de uma amostra fora da curva (as outras 6 ficaram entre 1,69 e 1,95 s).
- Primeira abertura: 6,76 s visível, porque a abertura do logo cobre a tela de propósito (só uma vez por aparelho). Os pins
  já estão prontos por baixo em 3,5 s. Quem abre pela primeira vez ainda passa pelo onboarding antes do mapa.
- Logo depois de uma atualização (cache vazio): 3,5 s. Área densa (110 pins visíveis de 150): 2,0 s. 4G ruim: 3,1 s.
- Para onde vai o tempo (perfil de CPU, celular médio, cache quente): ~1 s compilando e executando o JS, ~0,9 s rodando o app
  (entry 0,67 s, comum 0,22 s, tela do mapa 0,21 s); rede quase zero com cache.

Limitações: Chrome com limite de CPU não é um celular de verdade (GPU, memória e térmica diferentes); o mapa base
(openfreemap) é bloqueado neste ambiente e não entra no tempo; o Supabase é simulado por atraso fixo.
**Critério 1: aprovado na simulação para aberturas seguintes (mediana).** Só vira ✅ "validado" com o `map_ready` real
depois da publicação (painel abaixo), meta: mediana ≤ 2 s e p90 ≤ 3 s em `web_cold`.

## Medição real (depois da publicação) — como os dados são calculados
- O app grava um `map_ready` por abertura, quando os lugares chegam ao mapa:
  - `ms` = `performance.now()`, contado desde o início da navegação, na rede e no aparelho da pessoa;
  - `results` = quantidade de lugares.
- O contexto vai só com identificadores. O servidor recusa qualquer outro texto, e não há localização nem texto de busca.
  - `source`: `web_cold` quando a pessoa abriu o app direto no mapa (é isso que conta para o critério); `web_nav` quando chegou
    ao mapa vindo de outra tela.
  - `state`: `first_open` quando a abertura do logo apareceu; `repeat` nas aberturas seguintes; `hidden` quando a aba estava em
    segundo plano (fica fora).
  - `step`: tipo de rede informado pelo navegador (`4g`, `3g`, `2g`, `slow-2g`). O Safari do iPhone não informa e aparece como `unknown`.
- Relatório: `scripts/perf/map-ready-report.sql`, só leitura e só agregados.
  - Mostra mediana e p90 de 7 dias por tipo de abertura e por rede, por dia, e o que foi descartado.
  - Ficam fora as aberturas com a aba em segundo plano e as acima de 120 s (aba esquecida aberta).
  - Veredito: aprovado se as aberturas seguintes tiverem mediana ≤ 2 s e p90 ≤ 3 s, com pelo menos 30 amostras.
  - Coberto por teste automático com dados de valor conhecido.
- Quem recusou os registros em Configurações não entra.

## Medição real — consulta antiga (substituída pelo relatório acima)
`map_ready` grava `ms` desde o início da navegação (Web) e a quantidade de lugares; consulta para o painel:
`select percentile_cont(0.5) within group (order by (props->>'ms')::int), percentile_cont(0.9) within group (order by (props->>'ms')::int) from app_events where name = 'map_ready' and created_at > now() - interval '7 days';`
