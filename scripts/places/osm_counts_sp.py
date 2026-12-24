"""B1 · Contagens do OpenStreetMap no município de São Paulo, pelo Overpass.

Só CONTA (out count). Nenhum dado do OpenStreetMap é salvo ou importado: a base do OSM é ODbL
e o FOMO decidiu não misturá-la com a base importada do Overture.
"""
import argparse
import json
import os
import time

import requests

URL = 'https://overpass-api.de/api/interpreter'
AREA = 'area["boundary"="administrative"]["admin_level"="8"]["name"="São Paulo"]["wikidata"="Q174"]->.sp;'
QUERIES = {
    'amenity=bar': 'nwr["amenity"="bar"](area.sp);',
    'amenity=pub': 'nwr["amenity"="pub"](area.sp);',
    'amenity=nightclub': 'nwr["amenity"="nightclub"](area.sp);',
    'amenity=music_venue': 'nwr["amenity"="music_venue"](area.sp);',
    'amenity=biergarten': 'nwr["amenity"="biergarten"](area.sp);',
    'amenity=restaurant (referência)': 'nwr["amenity"="restaurant"](area.sp);',
    'bar/pub/nightclub com opening_hours': 'nwr["amenity"~"^(bar|pub|nightclub)$"]["opening_hours"](area.sp);',
    'bar/pub/nightclub com nome contendo samba': 'nwr["amenity"~"^(bar|pub|nightclub)$"]["name"~"samba",i](area.sp);',
    'bar/pub/nightclub com live_music=yes': 'nwr["amenity"~"^(bar|pub|nightclub)$"]["live_music"="yes"](area.sp);',
}


def count(body):
    q = f'[out:json][timeout:120];{AREA}({body});out count;'
    erro = 'sem resposta'
    for attempt in range(4):
        try:
            r = requests.post(URL, data={'data': q}, timeout=180,
                              headers={'User-Agent': 'fomo-b1-medicao (github actions; contato no repositorio)'})
            if r.status_code == 200:
                t = r.json()['elements'][0]['tags']
                return {k: int(t[k]) for k in ('nodes', 'ways', 'relations', 'total')}
            erro = f'HTTP {r.status_code}'
        except requests.RequestException as e:  # rede do runner instável: tenta de novo
            erro = type(e).__name__
        time.sleep(20 * (attempt + 1))
    return {'erro': erro}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='out')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    res = {'fonte': 'OpenStreetMap via Overpass (só contagem, ODbL, nada salvo)', 'contagens': {}}
    for k, body in QUERIES.items():
        res['contagens'][k] = count(body)
        print(k, res['contagens'][k], flush=True)
        time.sleep(5)
    with open(f'{a.out}/medicao-osm.json', 'w', encoding='utf-8') as f:
        json.dump(res, f, ensure_ascii=False, indent=1)
    L = ['## OpenStreetMap — município de São Paulo (só contagens)', '', '| Filtro | total |', '| --- | ---: |']
    for k, v in res['contagens'].items():
        L.append(f"| {k} | {v.get('total', v.get('erro'))} |")
    with open(f'{a.out}/medicao-osm.md', 'w', encoding='utf-8') as f:
        f.write('\n'.join(L) + '\n')


if __name__ == '__main__':
    main()
