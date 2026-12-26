"""B2b · Extrai os candidatos do piloto do Overture para um JSONL local, só com pyarrow (sem extensão do DuckDB).

Por que existe: o DuckDB precisa baixar as extensões httpfs e spatial de extensions.duckdb.org, um segundo domínio.
Com pyarrow, a leitura usa UM domínio só, o endpoint regional oficial do bucket do Overture:
    overturemaps-us-west-2.s3.us-west-2.amazonaws.com   (estilo virtual-hosted, região us-west-2, sem credencial)

Uso:
    python3 extract_pilot.py extrair  2026-12-16.0 saida.jsonl        # lê do S3 público
    python3 extract_pilot.py arquivo  pasta_ou_arquivo.parquet saida.jsonl 2026-12-16.0
                                                                       # lê arquivos oficiais já baixados
    python3 extract_pilot.py digital  saida.jsonl                      # impressão digital para comparar extrações

Mesmo filtro de scripts/places/pilot_rows.py (centro expandido, categorias de noite, confiança >= 0,6, aberto).
"""
import hashlib, json, struct, sys

BBOX = (-46.75, -46.60, -23.62, -23.52)  # xmin..xmin, ymin..ymin do bbox de cada lugar (igual ao piloto)
NIGHT = ['bar', 'brewery', 'lounge', 'alcoholic_beverage_venue', 'pub', 'cocktail_bar', 'wine_bar', 'beer_bar', 'sports_bar',
         'dance_club', 'nightlife_venue', 'night_club', 'karaoke', 'music_venue', 'jazz_and_blues', 'performing_arts_venue',
         'comedy_club']
HOST = 'overturemaps-us-west-2.s3.us-west-2.amazonaws.com'
COLS = ['id', 'names', 'basic_category', 'confidence', 'geometry', 'addresses', 'websites', 'phones', 'socials', 'sources',
        'operating_status']


def point(wkb):
    """Ponto em WKB (ISO ou EWKB, as duas ordens de bytes) → (lon, lat)."""
    b = bytes(wkb)
    end = '<' if b[0] == 1 else '>'
    typ = struct.unpack(end + 'I', b[1:5])[0]
    off = 9 if typ & 0x20000000 else 5  # EWKB com SRID
    if (typ & 0xFF) != 1 and typ % 1000 != 1:
        raise ValueError(f'geometria não é ponto: {typ}')
    return struct.unpack(end + 'dd', b[off:off + 16])


def ds_filter(pc):
    x, y = pc.field('bbox', 'xmin'), pc.field('bbox', 'ymin')
    return ((x >= BBOX[0]) & (x <= BBOX[1]) & (y >= BBOX[2]) & (y <= BBOX[3])
            & pc.field('basic_category').isin(NIGHT) & (pc.field('confidence') >= 0.6))


def rows_from(dataset, release):
    import pyarrow.compute as pc
    for batch in dataset.to_batches(columns=COLS, filter=ds_filter(pc)):
        for r in batch.to_pylist():
            if (r.get('operating_status') or 'open') != 'open':
                continue
            lon, lat = point(r['geometry'])
            yield dict(id=r['id'], nome=(r.get('names') or {}).get('primary'), cat=r['basic_category'],
                       confidence=float(r['confidence']), lon=lon, lat=lat, release=release,
                       enderecos=r.get('addresses'), sites=r.get('websites'), telefones=r.get('phones'),
                       redes=r.get('socials'), fontes=r.get('sources'))


def write(rows, out):
    n = 0
    with open(out, 'w', encoding='utf-8') as f:
        for d in rows:
            f.write(json.dumps(d, ensure_ascii=False, default=str) + '\n')
            n += 1
    print('linhas do piloto:', n)


def fingerprint(path):
    """Impressão digital estável: ordena por id e usa só campos que não dependem da biblioteca (id, nome, categoria,
    confiança com 6 casas, coordenada com 7 casas). Duas extrações iguais dão o mesmo valor."""
    keys = []
    with open(path, encoding='utf-8') as f:
        for line in f:
            d = json.loads(line)
            keys.append('|'.join([d['id'], d['nome'] or '', d['cat'], f"{d['confidence']:.6f}", f"{d['lon']:.7f}",
                                  f"{d['lat']:.7f}", str(len(d.get('fontes') or []))]))
    keys.sort()
    return {'linhas': len(keys), 'sha256': hashlib.sha256('\n'.join(keys).encode()).hexdigest()}


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    cmd = sys.argv[1]
    if cmd == 'digital':
        print(json.dumps(fingerprint(sys.argv[2])))
        return
    import pyarrow.dataset as pads
    if cmd == 'extrair':
        import pyarrow.fs as pafs
        rel, out = sys.argv[2], sys.argv[3]
        import os
        from urllib.parse import urlparse
        kw = {}
        px = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
        if px:  # o SDK da AWS não lê HTTPS_PROXY sozinho; o certificado vem de AWS_CA_BUNDLE
            u = urlparse(px)
            kw['proxy_options'] = {'scheme': u.scheme or 'http', 'host': u.hostname, 'port': u.port or 80}
        fs = pafs.S3FileSystem(anonymous=True, region='us-west-2', force_virtual_addressing=True,
                               endpoint_override='s3.us-west-2.amazonaws.com', scheme='https', **kw)
        ds = pads.dataset(f'overturemaps-us-west-2/release/{rel}/theme=places/type=place/', filesystem=fs, format='parquet')
        write(rows_from(ds, rel), out)
    elif cmd == 'arquivo':
        src, out, rel = sys.argv[2], sys.argv[3], sys.argv[4]
        write(rows_from(pads.dataset(src, format='parquet'), rel), out)
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
