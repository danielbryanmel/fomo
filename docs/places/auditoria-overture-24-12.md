# Trilha Overture — auditoria e plano (24/12)

## Situação do piloto

| Item | Estado |
| --- | --- |
| Recorte | centro expandido de SP, release 2026-12-16.0, categorias de noite, confiança ≥ 0,6 |
| Impressão digital | 3.639 linhas, sha256 `b509e4cb…475d` (CI, direto do S3, igual em DuckDB e pyarrow) |
| Classificação (CI) | 3.548 candidatos · 25 casam com curados · 49 duplicatas internas · 17 para revisão |
| Arquivo aqui | **não existe** — o host `overturemaps-us-west-2.s3.us-west-2.amazonaws.com` continua bloqueado nesta sessão; não tentei outro caminho |
| fomo-dev | tabelas `private.base_places`, `base_place_sources`, `place_import_batches` **existem e estão vazias** (consulta de leitura 24/12) |
| Produção | tabelas **não existem**; 69 curados ativos (25 com ponto aproximado, 11 sem fonte) |

## Arquivos e scripts (branch `fomo2/b2-base-importada`, PR #9)

| Arquivo | Papel | Testado |
| --- | --- | --- |
| `scripts/places/extract_pilot.py` + `pilot_rows.py` | extrai o recorte com pyarrow e calcula a impressão digital | sintaxe ok; extração depende do host |
| `scripts/places/import-pilot.mjs` | categoria, licença, caixa de SP, sinais de qualidade, deduplicação, SQL e relatório | 9/9 (PGlite) |
| `scripts/places/curados-fomo-dev.json` | os 69 curados para deduplicar | — |
| `supabase/migrations/20261224000100_base_places.sql` + rollback | 3 tabelas privadas | aplicada só no fomo-dev |
| **novo** `scripts/places/base-json.mjs` (esta branch) | gera `public/lugares/base.json` a partir do piloto classificado | 2/2 |

**Higiene:** a branch B2 tem 56 arquivos de build (`.auth-dist/`) e um `__pycache__` commitados por engano. Precisam sair antes de qualquer merge (não apaguei: pede sua decisão no PR #9).

## Avaliação

- **Deduplicação:** junção automática só com os mesmos termos até 150 m, ou nome ≥ 0,75 até 40 m; nome contido no outro vai para revisão. Duplicata interna: nome ≥ 0,85 até 60 m. Conservador — bom para não sumir com filial.
- **Categorias:** `musica_ao_vivo` sai do Overture mas **não é um `kind` do banco** (`venues.kind`: bar, balada, samba, pub, casa_de_show, ponto). Ao promover um lugar da base para curado: `musica_ao_vivo` → `casa_de_show` + tag `musica_ao_vivo`. Na camada de base estática não há problema (o ícone `musica_ao_vivo` existe).
- **Coordenadas:** Overture dá ponto, sem "precisão"; a confiança (`confidence`) é o sinal. Fora da caixa de SP vira sinal de revisão. Não há como saber "só a rua" como nos curados.
- **Licença:** só CDLA-Permissive-2.0, Apache-2.0 e CC0; registro com qualquer outra fonte (ex.: ODbL) é descartado inteiro, sem gravar nome nem coordenada. **Ao publicar, falta** "© Overture Maps Foundation" na atribuição do mapa (`MAP_ATTRIBUTION`) e o link da licença — o JSON já leva os dois.
- **Moderação:** status `candidate → needs_review → promoted/rejected` existe no banco do fomo-dev, mas **não há tela nem função** para revisar/promover. Os 17 de revisão hoje seriam revisados no SQL.
- **Compatibilidade:** o mapa já lê `public/lugares/base.json` (E1). Em produção o arquivo não existe, por isso a camada de base está vazia.

## Proposta (melhor que a original)

O plano original importava para tabelas em produção (migração + autorização) antes de mostrar qualquer coisa. Há um caminho mais curto e reversível:

1. **Base estática (sem migração, sem banco):** `base-json.mjs` gera `public/lugares/base.json` só com candidatos limpos (~3,5 mil). Vai no build, aparece como camada "segundo a base" (cinza, sem relato). Reverter = apagar o arquivo.
2. **fomo-dev:** importação completa nas tabelas privadas (procedimento A do doc existente) para exercitar deduplicação e revisão.
3. **Produção (B3), depois:** tabelas privadas + promoção a curado quando alguém fizer check-in num lugar da base (com moderação). Isso sim precisa de migração e da sua autorização.

O passo 1 já entrega o "mapa com a cidade" para a noite de estreia sem tocar no banco de produção.

## O que depende de você

1. Liberar o host acima **ou** rodar o passo 1 do procedimento B na sua máquina e anexar o `piloto.jsonl`.
2. Aprovar o caminho da base estática (passo 1) — inclui a linha de atribuição do Overture no mapa.
3. Decidir a limpeza de `.auth-dist/` e `__pycache__` no PR #9.
4. Para o B3: a regra "check-in em lugar da base promove o lugar (com moderação)".

Com o arquivo em mãos, o resto é: `extract_pilot.py digital` (confere a impressão digital) → `base-json.mjs` → build. Minutos.
