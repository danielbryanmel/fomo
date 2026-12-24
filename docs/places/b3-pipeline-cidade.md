# B3 — Pipeline de importação da cidade e fila de revisão

Estado (24/12, 2ª sprint): **B2 e B3 aplicadas só no fomo-dev** (autorizadas pelo dono; conferência antes/depois: mudaram só os 4 objetos previstos). Produção: nada aplicado. Importação no fomo-dev: pronta no workflow, **bloqueada** até existir o segredo `FOMO_DEV_DB_URL` (ver abaixo).

## O que existe

| Peça | Arquivo | Testado em |
| --- | --- | --- |
| Extração da cidade (Overture, S3 público, polígono do município) | `scripts/places/city_extract.py` | só roda no GitHub Actions (S3 bloqueado nesta sessão) |
| Pipeline: normaliza, mapeia categoria, dedup geo+nome, licença por fonte, região, etiquetas, relatório, SQL idempotente | `scripts/places/pipeline.mjs` | `pipeline.test.mjs` (9 testes) |
| Prova de importação em banco descartável (3 aplicações + decisão humana preservada + curados intocados) | `scripts/places/import-check.mjs` | PGlite 18.7 e PostgreSQL 16.15 local; PG17 no workflow |
| Fila de revisão (região, etiquetas sugeridas, quem/quando/nota, `approved`) | `supabase/migrations/20261226000100_base_places_revisao.sql` | `run.mjs` bloco B3 (12 testes) |
| Rollback | `supabase/rollback/20261226000100_base_places_revisao.rollback.sql` | `rollback.test.mjs` |
| Workflow da cidade | `.github/workflows/base-cidade.yml` | sintaxe; execução depende do push |
| Testes do banco em PostgreSQL 17 a cada push | job `database-pg17` em `ci.yml` | — |

## Regras do pipeline

- Entra só lugar de noite (bar, pub, balada, música ao vivo, casa de show); restaurante fica fora.
- Fonte com licença ODbL, mista ou desconhecida → o registro inteiro fica fora (não grava nem o nome).
- Cada registro guarda provedor, release, id original e cada fonte com sua licença (`base_place_sources`).
- Dedup: a até 150 m de um dos 69 curados com nome parecido → `duplicate_curated`, ligado ao id do curado; entre importados, fica o de maior confiança.
- Confiança < 0,7 ou sem endereço/contato → `needs_review`.
- Ids determinísticos (UUID v5 de provedor + id externo): rodar duas vezes gera o mesmo SQL, byte a byte.
- Reimportar nunca desfaz decisão humana (`approved`, `rejected`, `promoted`) e nunca toca em `public.venues`.
- Importado nunca vira lugar ativo: `public.venues` só muda por promoção manual (fora deste PR).

## Fila de revisão (migração 20261226000100)

- `base_places_review_queue(status, região, tipo, limite, offset)` e `base_places_review_summary()` — leitura, só moderador.
- `decide_base_place(id, approved|rejected|candidate, nota)` — só moderador; registra quem, quando e a nota; não decide duplicata.
- Tudo SECURITY DEFINER com `search_path = ''`, sem acesso para `anon`/`public`. Não muda RLS de nenhuma tabela existente.

## Impacto e rollback

- Só adiciona colunas anuláveis, um índice e três funções em `private.base_places` (tabela vazia em produção — que ainda nem tem a migração B2).
- Ordem de aplicação: `20261224000100_base_places` → `20261226000100_base_places_revisao`.
- Rollback: o arquivo em `supabase/rollback/` remove funções, índice e colunas e devolve `approved` → `candidate`.

## Números reais (workflow `base-cidade.yml`, Overture 2026-12-16.0, município inteiro)

Extração: 9.102 linhas, sha256 `68d91795…a108d`. Duas execuções do pipeline (entrada invertida) → SQL e relatório idênticos (`e8b66f3e…`, `584df955…`).

| | n |
| --- | ---: |
| Entrada (noite, confiança ≥ 0,6) | 9.102 |
| Excluídos por licença | 0 |
| **Aproveitáveis (candidatos limpos)** | **8.960** |
| Para revisão humana | 31 |
| Iguais a curados | 30 (28 dos 69 curados achados) |
| Duplicatas internas | 81 |

Por tipo (aproveitáveis): bar 7.502 · música ao vivo 1.002 · balada 358 · casa de show 98.
Confiança: ≥ 0,8 = 5.006 · 0,7–0,8 = 2.509 · 0,6–0,7 = 1.445.
Região: 5.955 (66%) só por zona aproximada; os 27 bairros dos curados cobrem o resto.
Sinais: 1.026 "confirmar música ao vivo", 503 sem contato, 277 sem endereço, 196 categoria genérica.

Importação no banco descartável, 3 aplicações: PGlite 18.7 e **PostgreSQL 17.12** → 9.102 lugares, 18.205 fontes, 1 lote nas duas; idempotente; decisão humana preservada; curados intocados; ~0,5–0,7 s.

### Problemas de qualidade vistos na amostra (sem nomes: documento público)
- Um par curado × importado ficou errado: o importado de mesmo nome do curado não pareou (coordenada do curado a mais de 150 m) e foi sugerido como par de outro curado vizinho. Revisar coordenadas dos curados com `geo_precision = rua`.
- Categoria do Overture é ruidosa: estabelecimentos sem relação com música (ex.: escola infantil, chácara fora da cidade) aparecem como `music_venue`; razões sociais ("… Ltda ME") aparecem como bar. Música ao vivo exige revisão humana antes de virar etiqueta.
- 41 curados sem par: casas de show grandes e rooftops que o Overture classifica em outra categoria. Esperado.
- Achado e corrigido: CEP com mais de 20 caracteres derrubava a importação real (teste novo).

Regra de publicação (decisão do dono, 24/12): comentários e textos públicos do GitHub só com estatísticas agregadas.

## Revisão do centro (centro-1)

- 200 candidatos mais centrais (raio ~705 m de República/Sé/Bixiga), revisados pelo Claude só por nome, tipo e posição, sem visita.
- 20 rejeitados (10%): comércio que não é de noite (lanchonete, agência, chaveiro, loja), órgão público, escola, praça, lugares de outra cidade, 3 duplicatas.
- 6 sugestões de categoria (música ao vivo, balada, casa de show) ficam para moderador humano: nada vira categoria definitiva sozinho.
- Arquivo público `scripts/places/revisao-centro.json`: só ids e decisões.

## Regra nova do pipeline (a partir da revisão)

`nome_nao_noturno`: nome com lanchonete, restaurante, mercado, padaria, igreja, escola, chaveiro, agência, hotel… e SEM palavra de noite (bar, boteco, chopp, club, samba…) → `needs_review`, fora do mapa. Na amostra revisada: 9 de 10 sinalizados eram mesmo erro. Na cidade: 178 lugares. Adega, tabacaria e espetaria ficam de fora da regra (são rolê de verdade na periferia).

## Qualidade na cidade (agregado da base gerada, antes da regra nova)

Nomes com: adega 399 · lanchonete 302 · restaurante 299 · tabacaria/narguilé 258 · espetaria 167 · mercado/padaria 102 · karaokê 65 · teatro 63 · igreja/escola 32 · hotel 9. Pares com o mesmo nome a < 150 m: 10. Lugares em coordenada repetida: 43. Fora do município: 0.

## Base estática (Preview do fomo-dev)

Branch `fomo2/b3-base-estatica-cidade` (gerado pelo workflow, execução manual `publicar_base`). Só `[id, nome, tipo, lon, lat]`; música ao vivo da fonte aparece como "Lugar · segundo a base"; crédito "© Overture Maps Foundation" no arquivo e na atribuição do mapa. Reverter: apagar `public/lugares/base.json` (o mapa volta a não ter camada de base).

## Importar no fomo-dev (depende do dono)

1. Supabase → projeto **fomo-dev** → Connect → copiar a connection string (pooler, sessão).
2. GitHub → Settings → Secrets and variables → Actions → New secret `FOMO_DEV_DB_URL`.
3. Actions → "Base de lugares (B3)" → Run workflow → marcar `importar_fomo_dev`.
O passo recusa qualquer URL que não seja do projeto `wxgedfotamcfqvewbfxh` e qualquer uma de produção; importa duas vezes, aplica a revisão e publica só contagens.
