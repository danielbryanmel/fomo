"""B1 · Mede os lugares do Overture dentro do município de São Paulo.

Só lê dados públicos (S3 do Overture, sem credencial). Não grava em banco nenhum.
Saída em --out: medicao-overture.json, medicao-overture.md e dois Parquet de candidatos
(cidade inteira e centro expandido), só categorias de noite, para o piloto B2.

O polígono do município vem do tema divisions do Overture, que contém dados sob ODbL:
ele é usado só para filtrar aqui e não é salvo nem importado.
"""
import argparse
import json
import os
import sys
import time

import duckdb

S3 = 's3://overturemaps-us-west-2/release/{rel}/theme={theme}/type={type}/*'
# Caixa que contém o município (com folga). Serve só para podar a leitura no S3.
BBOX = dict(xmin=-46.83, xmax=-46.36, ymin=-24.01, ymax=-23.35)
# Retângulo usado pelo Open Places (Centro e Pinheiros) para conferir a medição contra a deles.
FRAME = dict(xmin=-46.7, xmax=-46.6, ymin=-23.6, ymax=-23.52)

# basic_category do Overture -> categoria do FOMO (restaurantes ficam fora da importação nesta fase).
FOMO = {
    'bar': 'bares', 'brewery': 'bares', 'lounge': 'bares', 'alcoholic_beverage_venue': 'bares', 'pub': 'bares',
    'cocktail_bar': 'bares', 'wine_bar': 'bares', 'beer_bar': 'bares', 'sports_bar': 'bares',
    'dance_club': 'baladas', 'nightlife_venue': 'baladas', 'night_club': 'baladas', 'karaoke': 'baladas',
    'music_venue': 'musica_ao_vivo', 'jazz_and_blues': 'musica_ao_vivo',
    'performing_arts_venue': 'shows', 'comedy_club': 'shows',
}
NIGHT_REGEX = r'(bar|pub|club|lounge|karaoke|music|jazz|samba|night|brew|beer|cocktail|wine|comedy|performing|dance)'


def log(*a):
    print(*a, flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--release', required=True)
    ap.add_argument('--out', default='out')
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    rel = args.release
    t0 = time.time()

    con = duckdb.connect()
    for ext in ('httpfs', 'spatial'):
        con.execute(f'INSTALL {ext}; LOAD {ext};')
    con.execute("SET s3_region='us-west-2'")

    places = S3.format(rel=rel, theme='places', type='place')
    areas = S3.format(rel=rel, theme='divisions', type='division_area')
    result = {'release': rel, 'fonte': 'Overture Maps Foundation, tema places', 'avisos': []}

    # ---------- esquema (para não supor colunas) ----------
    desc = con.execute(f"DESCRIBE SELECT * FROM read_parquet('{places}', hive_partitioning=1) LIMIT 0").fetchall()
    cols = {r[0]: r[1] for r in desc}
    result['colunas_places'] = cols
    log('colunas places:', json.dumps(cols, ensure_ascii=False)[:3000])
    geom_places = 'geometry' if 'GEOMETRY' in cols.get('geometry', '').upper() else 'ST_GeomFromWKB(geometry)'
    if 'basic_category' in cols:
        cat = 'basic_category'
    else:
        cat = 'categories.primary'
        result['avisos'].append('sem basic_category neste release: usando categories.primary')
    has_status = 'operating_status' in cols
    src_type = cols.get('sources', '')
    has_license = 'license' in src_type.lower()
    result['licenca_por_registro_no_schema'] = has_license

    # ---------- polígono do município ----------
    adesc = {r[0]: r[1] for r in con.execute(f"DESCRIBE SELECT * FROM read_parquet('{areas}', hive_partitioning=1) LIMIT 0").fetchall()}
    geom_areas = 'geometry' if 'GEOMETRY' in adesc.get('geometry', '').upper() else 'ST_GeomFromWKB(geometry)'
    cand = con.execute(f"""
        SELECT id, subtype, class, names.primary AS nome, region,
               {geom_areas} AS g,
               ST_Area_Spheroid(ST_FlipCoordinates({geom_areas})) / 1e6 AS km2
        FROM read_parquet('{areas}', hive_partitioning=1)
        WHERE country = 'BR' AND region = 'BR-SP' AND names.primary = 'São Paulo'
          AND bbox.xmin > -47.5 AND bbox.xmax < -46.0 AND bbox.ymin > -24.5 AND bbox.ymax < -23.0
    """).fetchall()
    result['poligonos_candidatos'] = [
        {'id': c[0], 'subtype': c[1], 'class': c[2], 'nome': c[3], 'km2': round(c[6], 1)} for c in cand]
    log('candidatos:', result['poligonos_candidatos'])
    # Município de São Paulo: ~1.521 km² (IBGE). Escolhe o candidato mais perto disso.
    ok = [c for c in cand if 1300 <= c[6] <= 1700]
    if not ok:
        result['erro'] = 'nenhum polígono com área entre 1.300 e 1.700 km²; medição da cidade não feita'
        write(args.out, result)
        sys.exit(1)
    best = min(ok, key=lambda c: abs(c[6] - 1521))
    result['poligono'] = {'id': best[0], 'subtype': best[1], 'km2': round(best[6], 1),
                          'nota': 'tema divisions (ODbL): usado só para filtrar, não armazenado'}
    con.execute(f"""CREATE TEMP TABLE muni AS
        SELECT {geom_areas} AS g FROM read_parquet('{areas}', hive_partitioning=1) WHERE id = ?""", [best[0]])

    # ---------- lugares dentro do município ----------
    status_col = 'operating_status' if has_status else "NULL"
    con.execute(f"""
        CREATE TEMP TABLE p AS
        SELECT id, names.primary AS nome, {cat} AS cat, confidence AS conf, {status_col} AS status,
               sources, websites, phones, socials, emails, addresses, brand,
               {geom_places} AS g,
               ST_X({geom_places}) AS lon, ST_Y({geom_places}) AS lat
        FROM read_parquet('{places}', hive_partitioning=1)
        WHERE bbox.xmin BETWEEN {BBOX['xmin']} AND {BBOX['xmax']}
          AND bbox.ymin BETWEEN {BBOX['ymin']} AND {BBOX['ymax']}
    """)
    con.execute("DELETE FROM p WHERE NOT ST_Intersects(g, (SELECT g FROM muni))")
    total = con.execute('SELECT count(*), count(*) FILTER (conf >= 0.6), count(*) FILTER (conf >= 0.8) FROM p').fetchone()
    result['cidade_total'] = {'todos': total[0], 'conf_0_6': total[1], 'conf_0_8': total[2]}

    # categorias de noite e restaurante, em 3 níveis de confiança
    rows = con.execute(f"""
        SELECT cat, count(*) n, count(*) FILTER (conf >= 0.6) n06, count(*) FILTER (conf >= 0.8) n08
        FROM p WHERE regexp_matches(coalesce(cat, ''), '{NIGHT_REGEX}') OR cat = 'restaurant'
             OR cat IN ({','.join(repr(k) for k in FOMO)})
        GROUP BY cat ORDER BY n DESC LIMIT 120
    """).fetchall()
    result['categorias_noite_e_restaurante'] = [
        {'categoria': r[0], 'fomo': FOMO.get(r[0], 'restaurante (fora)' if r[0] == 'restaurant' else 'revisar'),
         'todos': r[1], 'conf_0_6': r[2], 'conf_0_8': r[3]} for r in rows]
    fomo = {}
    for r in rows:
        k = FOMO.get(r[0])
        if k:
            f = fomo.setdefault(k, {'todos': 0, 'conf_0_6': 0, 'conf_0_8': 0})
            f['todos'] += r[1]; f['conf_0_6'] += r[2]; f['conf_0_8'] += r[3]
    result['fomo_por_categoria'] = fomo
    result['fomo_noite_total'] = {k: sum(v[k] for v in fomo.values()) for k in ('todos', 'conf_0_6', 'conf_0_8')}

    night_list = ','.join(f"'{k}'" for k in FOMO)
    night = f"cat IN ({night_list})"
    if has_status:
        result['status_noite'] = dict(con.execute(
            f"SELECT coalesce(status, '(vazio)'), count(*) FROM p WHERE {night} GROUP BY 1 ORDER BY 2 DESC").fetchall())

    # fontes e licenças por registro (noite, conf >= 0.6)
    lic_expr = "s.license" if has_license else "NULL"
    result['fontes_noite_conf_0_6'] = [
        {'dataset': r[0], 'licenca': r[1], 'registros': r[2]} for r in con.execute(f"""
        SELECT s.dataset, {lic_expr} AS lic, count(DISTINCT id)
        FROM (SELECT id, unnest(sources) AS s FROM p WHERE {night} AND conf >= 0.6)
        GROUP BY 1, 2 ORDER BY 3 DESC""").fetchall()]

    # preenchimento dos campos (noite, conf >= 0.6)
    fill = con.execute(f"""
        SELECT count(*),
               count(*) FILTER (len(coalesce(websites, [])) > 0),
               count(*) FILTER (len(coalesce(phones, [])) > 0),
               count(*) FILTER (len(coalesce(socials, [])) > 0),
               count(*) FILTER (len(coalesce(addresses, [])) > 0),
               count(*) FILTER (brand IS NOT NULL)
        FROM p WHERE {night} AND conf >= 0.6""").fetchone()
    n = max(fill[0], 1)
    result['preenchimento_noite_conf_0_6'] = {
        'registros': fill[0], 'site_%': round(100 * fill[1] / n, 1), 'telefone_%': round(100 * fill[2] / n, 1),
        'redes_%': round(100 * fill[3] / n, 1), 'endereco_%': round(100 * fill[4] / n, 1),
        'marca_%': round(100 * fill[5] / n, 1), 'horario': 'o tema places não traz horário', 'fotos': 'o tema places não traz fotos'}

    # conferência contra o Open Places (mesmo retângulo, conf >= 0.6, categoria exata)
    chk = con.execute(f"""
        SELECT count(*) FILTER (cat = 'bar'), count(*) FILTER (cat = 'restaurant'), count(*)
        FROM read_parquet('{places}', hive_partitioning=1)
        WHERE bbox.xmin BETWEEN {FRAME['xmin']} AND {FRAME['xmax']} AND bbox.ymin BETWEEN {FRAME['ymin']} AND {FRAME['ymax']}
          AND confidence >= 0.6""".replace('cat =', f'{cat} =')).fetchone()
    result['conferencia_open_places'] = {
        'retangulo': FRAME, 'bar': chk[0], 'restaurant': chk[1], 'todos': chk[2],
        'referencia_2026_12_16': {'bar': 2149, 'restaurant': 8650, 'todos': 90726}}

    # candidatos para o piloto B2 (só noite, conf >= 0.6, aberto quando houver status)
    status_ok = "AND coalesce(status, 'open') = 'open'" if has_status else ''
    base_sel = f"""SELECT id, nome, cat, conf, status, lon, lat, websites, phones, socials, addresses, sources
                   FROM p WHERE {night} AND conf >= 0.6 {status_ok}"""
    con.execute(f"COPY ({base_sel}) TO '{args.out}/candidatos-cidade.parquet' (FORMAT parquet)")
    con.execute(f"""COPY ({base_sel} AND lon BETWEEN -46.75 AND -46.6 AND lat BETWEEN -23.62 AND -23.52)
                    TO '{args.out}/candidatos-centro-expandido.parquet' (FORMAT parquet)""")
    result['candidatos'] = {
        'cidade': con.execute(f"SELECT count(*) FROM ({base_sel})").fetchone()[0],
        'centro_expandido': con.execute(
            f"SELECT count(*) FROM ({base_sel} AND lon BETWEEN -46.75 AND -46.6 AND lat BETWEEN -23.62 AND -23.52)").fetchone()[0],
        'filtro': f'categorias de noite, confiança >= 0,6{", status aberto" if has_status else ""}'}
    result['segundos'] = round(time.time() - t0)
    write(args.out, result)


def write(out, r):
    with open(f'{out}/medicao-overture.json', 'w', encoding='utf-8') as f:
        json.dump(r, f, ensure_ascii=False, indent=1, default=str)
    L = [f"## Overture {r.get('release')} — município de São Paulo", '']
    if 'erro' in r:
        L += [f"**Erro:** {r['erro']}", '', f"Candidatos: {r.get('poligonos_candidatos')}"]
    else:
        p = r['poligono']
        L += [f"Polígono: `{p['id']}` ({p['subtype']}), {p['km2']} km² — {p['nota']}", '',
              f"Lugares no município: {r['cidade_total']}", '',
              '| Categoria FOMO | todos | conf ≥ 0,6 | conf ≥ 0,8 |', '| --- | ---: | ---: | ---: |']
        for k, v in r['fomo_por_categoria'].items():
            L.append(f"| {k} | {v['todos']} | {v['conf_0_6']} | {v['conf_0_8']} |")
        t = r['fomo_noite_total']
        L += [f"| **noite (total)** | {t['todos']} | {t['conf_0_6']} | {t['conf_0_8']} |", '',
              '| Categoria Overture | FOMO | todos | conf ≥ 0,6 | conf ≥ 0,8 |', '| --- | --- | ---: | ---: | ---: |']
        for c in r['categorias_noite_e_restaurante']:
            L.append(f"| {c['categoria']} | {c['fomo']} | {c['todos']} | {c['conf_0_6']} | {c['conf_0_8']} |")
        L += ['', f"Status (noite): {r.get('status_noite')}", '',
              f"Fontes e licenças (noite, conf ≥ 0,6): {r['fontes_noite_conf_0_6']}", '',
              f"Licença por registro no schema: {r['licenca_por_registro_no_schema']}", '',
              f"Preenchimento: {r['preenchimento_noite_conf_0_6']}", '',
              f"Conferência Open Places: {r['conferencia_open_places']}", '',
              f"Candidatos ao piloto: {r['candidatos']}", '', f"Avisos: {r['avisos']}", f"Tempo: {r['segundos']} s", '']
    with open(f'{out}/medicao-overture.md', 'w', encoding='utf-8') as f:
        f.write('\n'.join(L))
    print('\n'.join(L))


if __name__ == '__main__':
    main()
