"""B3 · Extrai do Overture (S3 público) os lugares de NOITE do município de São Paulo para um JSONL LOCAL do runner.

Roda no GitHub Actions (o S3 do Overture não é acessível desta sessão de desenvolvimento). O JSONL não é publicado:
o workflow o usa só para rodar o pipeline e publicar o RELATÓRIO agregado (contagens + amostra de revisão).

    python3 scripts/places/city_extract.py --release 2026-12-16.0 --out out/cidade.jsonl

Filtro (o mesmo do piloto, agora na cidade inteira):
  - dentro do polígono do município (Overture divisions, locality ~1.521 km²; ODbL: usado só para filtrar, não é salvo);
  - categorias de noite (mesma lista de import-pilot.mjs); confiança >= 0,6; operating_status ausente ou 'open'.
Formato de cada linha: o mesmo de pilot_rows.py (id, nome, cat, confidence, lon, lat, release, enderecos, sites,
telefones, redes, fontes).
"""
import argparse, json, os, sys
import duckdb

NIGHT = ['bar', 'brewery', 'lounge', 'alcoholic_beverage_venue', 'pub', 'cocktail_bar', 'wine_bar', 'beer_bar', 'sports_bar',
         'dance_club', 'nightlife_venue', 'night_club', 'karaoke', 'music_venue', 'jazz_and_blues', 'performing_arts_venue',
         'comedy_club']
BBOX = dict(xmin=-46.83, xmax=-46.36, ymin=-24.01, ymax=-23.35)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--release', required=True)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
    con = duckdb.connect()
    for e in ('httpfs', 'spatial'):
        con.execute(f'INSTALL {e}; LOAD {e};')
    con.execute("SET s3_region='us-west-2'")
    S3 = 's3://overturemaps-us-west-2/release/{rel}/theme={t}/type={y}/*'
    places, areas = S3.format(rel=a.release, t='places', y='place'), S3.format(rel=a.release, t='divisions', y='division_area')
    pc = {r[0]: r[1] for r in con.execute(f"DESCRIBE SELECT * FROM read_parquet('{places}', hive_partitioning=1) LIMIT 0").fetchall()}
    ac = {r[0]: r[1] for r in con.execute(f"DESCRIBE SELECT * FROM read_parquet('{areas}', hive_partitioning=1) LIMIT 0").fetchall()}
    gp = 'geometry' if 'GEOMETRY' in pc.get('geometry', '').upper() else 'ST_GeomFromWKB(geometry)'
    ga = 'geometry' if 'GEOMETRY' in ac.get('geometry', '').upper() else 'ST_GeomFromWKB(geometry)'
    cat = 'basic_category' if 'basic_category' in pc else 'categories.primary'
    # município: o mesmo polígono da medição B1 (id conferido: 1.524,2 km², IBGE ~1.521); se o id mudar no release,
    # cai para a área 'locality' cujo tamanho mais se aproxima de 1.521 km² dentro da caixa da cidade.
    KNOWN = '7c96524b-ce3a-47dd-9fa4-8490a8d688fa'
    cands = con.execute(f"""
        SELECT id, ST_Area_Spheroid(ST_FlipCoordinates({ga})) / 1e6 AS km2
        FROM read_parquet('{areas}', hive_partitioning=1)
        WHERE subtype = 'locality' AND bbox.xmin >= {BBOX['xmin']} - 0.2 AND bbox.xmax <= {BBOX['xmax']} + 0.2
          AND bbox.ymin >= {BBOX['ymin']} - 0.2 AND bbox.ymax <= {BBOX['ymax']} + 0.2""").fetchall()
    known = [r for r in cands if r[0] == KNOWN]
    if not cands:
        sys.exit('polígono do município não encontrado')
    mid, km2 = known[0] if known else min(cands, key=lambda r: abs(r[1] - 1521))
    if not 1400 <= km2 <= 1650:
        sys.exit(f'polígono escolhido não parece o município ({km2:.1f} km²)')
    print(f'município: {mid} ({km2:.1f} km²){"" if known else " — id diferente do B1"}', flush=True)
    con.execute(f"CREATE TEMP TABLE muni AS SELECT {ga} AS g FROM read_parquet('{areas}', hive_partitioning=1) WHERE id = ?", [mid])
    q = ','.join(f"'{c}'" for c in NIGHT)
    status = "AND coalesce(operating_status, 'open') = 'open'" if 'operating_status' in pc else ''
    rows = con.execute(f"""
        SELECT id, names.primary, {cat}, confidence, ST_X({gp}), ST_Y({gp}),
               to_json(addresses), to_json(websites), to_json(phones), to_json(socials), to_json(sources)
        FROM read_parquet('{places}', hive_partitioning=1)
        WHERE bbox.xmin BETWEEN {BBOX['xmin']} AND {BBOX['xmax']} AND bbox.ymin BETWEEN {BBOX['ymin']} AND {BBOX['ymax']}
          AND {cat} IN ({q}) AND confidence >= 0.6 {status}
          AND ST_Intersects({gp}, (SELECT g FROM muni))""").fetchall()
    with open(a.out, 'w', encoding='utf-8') as f:
        for r in sorted(rows, key=lambda r: r[0]):
            d = dict(id=r[0], nome=r[1], cat=r[2], confidence=float(r[3]), lon=r[4], lat=r[5], release=a.release)
            for k, v in zip(['enderecos', 'sites', 'telefones', 'redes', 'fontes'], r[6:]):
                d[k] = json.loads(v) if v else None
            f.write(json.dumps(d, ensure_ascii=False, default=str, sort_keys=True) + '\n')
    print(f'lugares de noite na cidade: {len(rows)}', flush=True)


if __name__ == '__main__':
    main()
