# Base de lugares — auditoria técnica (24/12/2026)

Consultas só de leitura em produção (`eecdustglctcjirfbsrr`) e no fomo-dev (`wxgedfotamcfqvewbfxh`). Nada foi importado nem alterado.

## Onde estamos

| | Produção | fomo-dev |
| --- | --- | --- |
| Lugares curados ativos (`public.venues`) | 69 | 69 (iguais) |
| Por tipo | bar 33 · balada 16 · casa de show 12 · samba 4 · pub 2 · ponto 2 | igual |
| Sem `source_url` | 11 | — |
| Ponto aproximado (só a rua) | 25 (36%) | — |
| Conferidos | 25 a 28/11/2026 | — |
| Tabelas da base importada (`private.base_places`, `base_place_sources`, `place_import_batches`) | **não existem** | existem, **vazias** |

Piloto Overture (centro expandido, release 2026-12-16.0): 3.639 linhas, impressão digital calculada no CI direto do S3. Após deduplicação contra os curados: 3.548 novos, 25 casam com curado, 49 duplicados internos, 17 para revisão (números do CI, branch `fomo2/b2-base-importada`). O "3.565" citado antes é a mesma ordem de grandeza; o número que vale é o do relatório do CI.

**Bloqueio que continua:** o host `overturemaps-us-west-2.s3.us-west-2.amazonaws.com` não é liberado nesta sessão. Não tentei outro caminho.

## Avaliação por tema

| Tema | Situação | Risco | Recomendação |
| --- | --- | --- | --- |
| **Categorias** | 6 tipos do FOMO (`kind`) + 15 tags. Mapa do Overture → `kind` em `import-pilot.mjs` (bar, pub, balada, música ao vivo, casa de show); restaurante fora | "ponto" (2) e "samba" (4) são tipos com pouquíssimos lugares; categoria do Overture é a do dono do cadastro, não a da noite | Manter `kind` curto. Categoria importada entra como *origem* (`source_category`) e só vira `kind` confirmado após confirmação (E2 já separa "segundo a base" × confirmado) |
| **Licença** | Overture Places: CDLA-Permissive-2.0 (a maioria) + Apache/CC0 por fonte; o script rejeita outras | Misturar com ODbL (OSM) contamina a base | Continua: Overture sim; OSM só para criar lugar pontual com atribuição (já é assim no "Tô aqui"); Google fora |
| **Deduplicação** | Pura e testada: nome normalizado (sem "bar", artigos, "ltda"), Jaccard/contém, distância haversine; contra curados e interna | Redes (filiais com mesmo nome) e nomes genéricos ("Bar do Zé") | Regra atual exige nome **e** distância; filial a > 150 m fica separada (correto). Manter fila de revisão para score entre 0,6 e 0,85 |
| **Fechados** | Overture não diz "fechado"; tem `confidence` e some de uma release para outra | Lugar fechado no mapa = perda de confiança no primeiro uso | Coluna `last_seen_release` já existe: ausente em 2 releases seguidas → "possivelmente fechado" (some do mapa, fica no banco). Relato "fechou" no app é ideia para depois |
| **Confirmação comunitária** | Não existe para lugar importado | Importado parece tão confiável quanto curado | Proposta já na fila: "Confirmado pela galera" após check-ins de 3 pessoas diferentes; até lá, cartão "segundo a base" (E2) e sem ícone de categoria confirmada |
| **Importado × confirmado** | Separado por esquema: importado em `private.base_places`, curado em `public.venues`; promover = criar venue com `matched_venue_id` | — | Bom desenho; não juntar as tabelas |
| **Base × ao vivo** | Ao vivo só existe em `venues` (relato exige evento de venue curado); base é camada GPU sem estado | Importado não pode receber relato hoje | Decisão necessária antes de B3: o relato num importado **promove** o lugar a venue (com rascunho para moderação) — recomendo isso, é o caminho do "Tô aqui" |
| **Crescimento** | Camada de base GPU testada com 9.000 pontos (E1/R1.1); consulta `venues_live_in_bounds` limitada a 150 | Com milhares de venues, os pins conhecidos em HTML viram gargalo (avaliação na R1.1: migrar acima de ~300 por tela) | Ordem: importar como base (GPU) → promover por uso → só então pensar em mais venues por tela |

## Processo de importação (pronto para executar quando o arquivo existir)

Já escrito e testado na branch `fomo2/b2-base-importada` (`docs/places/importacao-overture.md`):
1. Extrair o recorte (pyarrow, sem extensão de DuckDB) → conferir a impressão digital do CI.
2. `import-pilot.mjs`: categoria, licença, caixa de SP, flags de qualidade, deduplicação → `importar.sql` + `relatorio.json`.
3. Retrato do fomo-dev antes → aplicar em lote numa transação que aborta se `public.venues` mudar → retrato depois.
4. Rollback: apagar o lote (cascata).

Produção (B3) exige: migração das três tabelas privadas (pacote com `--verify`), autorização explícita, e a decisão "relato em importado promove a venue".

## Restaurantes

Continuam fora. Justificativa de produto para entrar um dia: só os que viram noite (bar-restaurante com música, rooftop). Isso pede uma regra por horário/tag, não a categoria "restaurant" inteira — que triplicaria a base com lugares que fecham às 23 h.

## O que depende do Richard

1. Liberar **um** domínio (`overturemaps-us-west-2.s3.us-west-2.amazonaws.com`) **ou** rodar o passo 1 na máquina dele e anexar o `piloto.jsonl` (poucos MB).
2. Decidir: relato num lugar importado promove o lugar a venue? (recomendo sim, com moderação).
3. Revisar 11 curados sem fonte e 25 com ponto aproximado (36%) — é a base que os primeiros amigos vão ver.
