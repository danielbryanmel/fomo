# Importação do Overture no fomo-dev — acesso aos dados e procedimento

## Endereço oficial (conferido na documentação do Overture em 23/12/2026)
- Bucket: `s3://overturemaps-us-west-2/release/<RELEASE>/theme=places/type=place/` — região `us-west-2`, leitura
  pública sem credencial (`--no-sign-request`). Release atual: `2026-12-16.0` (resolver pelo STAC
  `https://stac.overturemaps.org/catalog.json`, que sempre aponta para a última).
- Espelho no Azure: `https://overturemapswestus2.blob.core.windows.net/release/<RELEASE>` (mesmo conteúdo).

## Os dois endereços S3 que apareceram
`s3://overturemaps-us-west-2` é o nome do bucket, não um domínio. Por HTTPS, o mesmo bucket responde em dois hosts:

| Host | Tipo | Quem usa |
|---|---|---|
| `overturemaps-us-west-2.s3.amazonaws.com` | endpoint **global** (legado), estilo virtual-hosted | DuckDB por padrão (endpoint `s3.amazonaws.com` + `vhost`) |
| `overturemaps-us-west-2.s3.us-west-2.amazonaws.com` | endpoint **regional**, estilo virtual-hosted | AWS SDK e pyarrow com `region='us-west-2'`; é a forma que o Overture usa nos links HTTP de PMTiles |

Os dois servem os mesmos arquivos. O regional é o recomendado pela AWS e evita redirecionamento.

## Domínio a liberar: exatamente um
**`overturemaps-us-west-2.s3.us-west-2.amazonaws.com`**

- Não liberar `*.amazonaws.com`, `s3.amazonaws.com` nem o host global.
- Não precisa de `stac.overturemaps.org` (a release fica fixa no comando) nem de `extensions.duckdb.org`:
  a extração usa `scripts/places/extract_pilot.py`, que lê com **pyarrow** (pacote do PyPI, já permitido) e não
  baixa extensão do DuckDB.
- O CI confere que a extração com pyarrow é idêntica à do DuckDB (impressão digital igual) antes de usarmos.

## Impressão digital de referência (release 2026-12-16.0)
Calculada no CI direto do S3, igual nas duas leituras (DuckDB e pyarrow), run 51478534196:
`3.639 linhas · sha256 b509e4cb8168d1520a57bff15a9fc8cbe6bd0173e4b2fb3a26fe15fcd413475d`

## Procedimento A — com o domínio liberado
1. `python3 scripts/places/extract_pilot.py extrair 2026-12-16.0 piloto.jsonl`
2. `python3 scripts/places/extract_pilot.py digital piloto.jsonl` → precisa ser igual à impressão digital do CI.
3. `node scripts/places/import-pilot.mjs piloto.jsonl scripts/places/curados-fomo-dev.json saida/` → relatório e SQL.
4. Conferir o relatório (mesmos números do CI: 3.548 / 25 / 49 / 17).
5. Retrato do fomo-dev antes (69 lugares, contagens) → aplicar `saida/importar.sql` no fomo-dev em lotes; a transação
   confere que `public.venues` continua com 69 e aborta se mudar → retrato depois.
6. Rollback testado: `delete from private.place_import_batches where id = <lote>` (cascata).

## Procedimento B — com arquivo baixado fora daqui (sem liberar domínio)
Na sua máquina, com a AWS CLI (sem conta: `--no-sign-request`):
```
aws s3 cp --no-sign-request --recursive \
  s3://overturemaps-us-west-2/release/2026-12-16.0/theme=places/type=place/ ./overture-places/
```
São os arquivos oficiais, sem nenhuma alteração (dezenas de GB no mundo todo). Mais leve:
`pip install pyarrow` e rodar o passo 1 do procedimento A na sua máquina, que gera só o `piloto.jsonl` (poucos MB).
Depois anexe o arquivo na conversa. Aqui:
1. `python3 scripts/places/extract_pilot.py digital piloto.jsonl` — se for igual à impressão digital calculada pelo CI
   direto do S3, o arquivo é o oficial, sem alteração; se for diferente, paro.
2. Seguem os passos 3 a 6 do procedimento A.

Nada disso toca produção. Importação em produção (B3) exige plano e autorização próprios.
