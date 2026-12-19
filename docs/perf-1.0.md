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

**Critério 1 (≤ 2 s em 4G): NÃO atingido na simulação** para 1ª visita e para celular médio.
Gargalos, em ordem: (1) abertura animada do logo cobre a tela ~4,8 s a cada abertura do zero (decisão de produto);
(2) CPU interpretando ~4,4 MB de JS (expo-router 1,2 MB, maplibre 1,1 MB, reanimated 0,7 MB, react-dom 0,6 MB de fonte);
(3) download de 1,1 MB comprimido na 1ª visita.

## Medição real (depois da publicação)
`map_ready` grava `ms` desde o início da navegação (Web) e a quantidade de lugares; consulta para o painel:
`select percentile_cont(0.5) within group (order by (props->>'ms')::int), percentile_cont(0.9) within group (order by (props->>'ms')::int) from app_events where name = 'map_ready' and created_at > now() - interval '7 days';`
