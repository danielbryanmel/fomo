# Base de lugares, mapa e jornadas (25/12/2026)

## Base de lugares

**Pipeline (B3, #28)** — revisado e coberto por testes: ids determinísticos, deduplicação contra os 69 curados e entre
importados, licença por fonte (ODbL/mista/sem fonte excluídas), categoria duvidosa nunca vira definitiva, regra
`nome_nao_noturno`, importação idempotente que preserva decisão humana (PGlite + PostgreSQL 17).

**Importar no fomo-dev (procedimento seguro):** está pronto no workflow "Base de lugares (B3)" com trava de ambiente
(recusa produção e qualquer banco que não seja `wxgedfotamcfqvewbfxh`). Falta só o segredo `FOMO_DEV_DB_URL` (👤):
1. Supabase → fomo-dev → Connect → connection string (pooler, sessão).
2. GitHub → Settings → Secrets → Actions → `FOMO_DEV_DB_URL`.
3. Actions → "Base de lugares (B3)" → Run workflow → `importar_fomo_dev`.
Resultado esperado: 9.102 lugares, 18.205 fontes, 1 lote, 69 curados intocados; o comentário do PR mostra só contagens.

**Revisão humana:** a fila do moderador (`base_places_review_queue`, `decide_base_place`) está no fomo-dev. A revisão
centro-1 (200 lugares, 20 rejeitados) é do Claude, sem visita — precisa de confirmação de alguém de SP.
Proposta: moderador revisa por bairro, 20 por vez, priorizando os sinais `confirmar_musica_ao_vivo`, `nome_nao_noturno`
e `sem_contato`.

**base.json (#30, #32):** só `[id, nome, tipo, lon, lat]`, 776 KB (360 KB comprimido), crédito "© Overture Maps
Foundation (CDLA-Permissive-2.0)" no arquivo e na atribuição do mapa. Agora (#32): arquivo ausente (Vercel devolve HTML
200), JSON quebrado ou linha inválida não derrubam o mapa (testado no navegador); linha inválida é descartada.

**Atualização futura:** o Overture publica releases mensais. Proposta: rodar o workflow com o release novo, comparar
contagens com o anterior (lugares novos, sumidos, mudança de categoria), reaplicar a revisão (decisões ficam no banco e em
`revisao-centro.json`, por id) e só então regerar o `base.json`. Lugar que some no release novo não sai do mapa
automaticamente: vai para revisão.

## Mapa e descoberta (milhares de lugares)

| Tema | Estado | Evidência |
| --- | --- | --- |
| Celular intermediário | 🟡 medido só em CPU 4× + GL por software | 19–20 fps no arraste com 0 ou 8.771 lugares; 3x: 11 → 19,5 fps com #29 |
| Agrupamento | ✅ base na GPU (clusters do MapLibre), ao vivo por cima | capturas z11–z16.5 |
| Pins e etiquetas | ✅ 0 sobreposição nos zooms 12,5–16; nomes cortados com "…" por desenho | `rotulos.py` |
| Busca por nome | ✅ **nova** (#32): curados + base, sem acento, mais perto primeiro, < 40 ms | `base-busca.test.mjs` |
| Busca por categoria | ✅ chips (curados); base ainda não filtra por chip | — |
| Proximidade | ✅ distância a partir de você/bairro, senão do centro do mapa | — |
| Cache por região | ✅ R1.1 (`area-cache`) para a consulta ao vivo; a base é um arquivo só | `area-cache.test.mjs` |
| Carregamento progressivo | 🟡 base inteira num arquivo; camada completa em ~3,5 s (CPU 4×), parse não medido isoladamente | proposta: por região se o arquivo crescer |
| Sem resultados | ✅ estado vazio com "Limpar busca e categoria"; base evita "nada" quando o lugar existe | fluxo testado |
| Importados não confirmados | ✅ contorno tracejado, "segundo a base", "Ainda não confirmado pela galera", fonte e licença | capturas |

## Jornadas (build de laboratório da integração, 390 px)

| Passo | Resultado | Problema / ação |
| --- | --- | --- |
| 1. Abrir | 3 toques até o mapa (~9 s com a animação de abertura) | ok |
| 2. Descobrir | busca e chips funcionam | antes do #32, lugares da base não apareciam na busca |
| 3. Consultar | cartão → "Ver lugar" → ficha | ok |
| 4. Salvar | só no cartão | **corrigido no #34**: salvar também na ficha |
| 5. Quero ir | lugar aparece em "Lugares" | ok (modo demonstração perde ao recarregar; no Supabase persiste) |
| 6. Check-in | 6 toques do lugar ao relato enviado; 13 casos de erro cobertos | ok (roteiro R2a) |
| 7. Como está | lotação, vibe, fila; teclado ok | ok |
| 8. Compartilhar | não existia depois do relato nem na ficha | **corrigido no #34**: "Chamar a galera" e compartilhar na ficha |
| 9. Voltar | abre direto no mapa, sem repetir a abertura | ok |

Ainda parecem protótipo: Feed sem conteúdo real (depende de uso), "Rolês marcados" com dados de demonstração no lab,
modo demonstração sem persistência (só afeta o lab).
