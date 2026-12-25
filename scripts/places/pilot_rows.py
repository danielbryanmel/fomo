"""B2 · Lê do S3 público do Overture os candidatos do piloto e grava um JSONL LOCAL no runner (não é publicado).
O workflow usa esse arquivo só para gerar o relatório agregado da importação (contagens, sinais, pares com curados)."""
import json, sys
import duckdb
rel, out = sys.argv[1], sys.argv[2]
NIGHT = ['bar','brewery','lounge','alcoholic_beverage_venue','pub','cocktail_bar','wine_bar','beer_bar','sports_bar','dance_club',
         'nightlife_venue','night_club','karaoke','music_venue','jazz_and_blues','performing_arts_venue','comedy_club']
con = duckdb.connect()
for e in ('httpfs', 'spatial'):
    con.execute(f'INSTALL {e}; LOAD {e};')
con.execute("SET s3_region='us-west-2'")
src = f's3://overturemaps-us-west-2/release/{rel}/theme=places/type=place/*'
cols = {r[0]: r[1] for r in con.execute(f"DESCRIBE SELECT * FROM read_parquet('{src}', hive_partitioning=1) LIMIT 0").fetchall()}
g = 'geometry' if 'GEOMETRY' in cols.get('geometry', '').upper() else 'ST_GeomFromWKB(geometry)'
q = ','.join(f"'{c}'" for c in NIGHT)
rows = con.execute(f"""SELECT id, names.primary, basic_category, confidence, ST_X({g}), ST_Y({g}),
  to_json(addresses), to_json(websites), to_json(phones), to_json(socials), to_json(sources)
  FROM read_parquet('{src}', hive_partitioning=1)
  WHERE bbox.xmin BETWEEN -46.75 AND -46.60 AND bbox.ymin BETWEEN -23.62 AND -23.52
    AND basic_category IN ({q}) AND confidence >= 0.6 AND coalesce(operating_status, 'open') = 'open'""").fetchall()
with open(out, 'w', encoding='utf-8') as f:
    for r in rows:
        d = dict(id=r[0], nome=r[1], cat=r[2], confidence=float(r[3]), lon=r[4], lat=r[5], release=rel)
        for k, v in zip(['enderecos', 'sites', 'telefones', 'redes', 'fontes'], r[6:]):
            d[k] = json.loads(v) if v else None
        f.write(json.dumps(d, ensure_ascii=False, default=str) + '\n')
print('linhas do piloto:', len(rows))
