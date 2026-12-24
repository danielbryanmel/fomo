"""E1 · Medição do mapa com 0/1.000/3.000/5.000/9.000 lugares, GPU (camada) × HTML (um elemento por ponto),
em celular intermediário simulado (390×844, DPR 2, CPU 4× mais lenta) e desktop (CPU 1×).
Saída: JSON por cenário + capturas. Renderização por software (SwiftShader): números absolutos são PESSIMISTAS
para GPU de celular real; a comparação entre modos é o que vale aqui."""
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = 'http://localhost:8780/'
INIT = "localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');"
PAN_JS = """async (ms) => {
  const map = window.__fomoMap; map.jumpTo({ center: [-46.672, -23.562], zoom: 13 });
  await new Promise(r => setTimeout(r, 700));
  let frames = 0, long = 0, worst = 0, last = performance.now(); const t0 = last; let dir = 1;
  await new Promise(res => { const step = (t) => { const dt = t - last; last = t; frames++; if (dt > 50) long++; worst = Math.max(worst, dt);
      map.panBy([6 * dir, 3 * dir], { animate: false }); if (frames % 60 === 0) dir = -dir;
      if (t - t0 < ms) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  const secs = (performance.now() - t0) / 1000; return { fps: +(frames / secs).toFixed(1), quadrosLentos: long, piorQuadroMs: Math.round(worst) };
}"""
ZOOM_JS = """async () => {
  const map = window.__fomoMap; map.jumpTo({ center: [-46.672, -23.562], zoom: 11 });
  await new Promise(r => setTimeout(r, 700));
  let frames = 0, long = 0, worst = 0, last = performance.now(); const t0 = last; let done = false;
  map.once('moveend', () => { done = true; });
  map.easeTo({ zoom: 15.5, duration: 2500 });
  await new Promise(res => { const step = (t) => { const dt = t - last; last = t; frames++; if (dt > 50) long++; worst = Math.max(worst, dt);
      if (!done) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  const secs = (performance.now() - t0) / 1000; return { fps: +(frames / secs).toFixed(1), quadrosLentos: long, piorQuadroMs: Math.round(worst) };
}"""
READY_JS = """async (n) => {
  const t = performance.now();
  for (;;) { const m = window.__fomoMap;
    if (m && m.isStyleLoaded() && (n === 0 || (m.getSource('base') && m.querySourceFeatures('base').length > 0) || document.querySelectorAll('.fomo-venue').length >= n * 0.5)) break;
    if (performance.now() - t > 60000) return -1; await new Promise(r => setTimeout(r, 50)); }
  return Math.round(performance.now());
}"""

TILEJSON = json.dumps({"tilejson": "3.0.0", "tiles": ["https://tiles.openfreemap.org/stub/{z}/{x}/{y}.pbf"], "minzoom": 0, "maxzoom": 14, "vector_layers": [{"id": l, "fields": {}} for l in ["park","landcover","landuse","water","waterway","building","transportation","transportation_name","place","boundary","aeroway","poi","water_name","mountain_peak","housenumber","aerodrome_label"]]})
async def stub_tiles(pg):
    """Os tiles do OpenFreeMap são bloqueados neste ambiente: respondemos vazio (cenário sem ruas) para o mapa
    ficar 'pronto'. No Preview, com tiles reais, o custo das ruas soma aos números daqui."""
    async def h(route):
        u = route.request.url
        if u.endswith('/planet'):
            await route.fulfill(status=200, content_type='application/json', body=TILEJSON)
        else:
            await route.fulfill(status=200, content_type='application/x-protobuf', body=b'')
    await pg.route('**/tiles.openfreemap.org/**', h)

async def scenario(b, n, mode, cpu, shots):
    mobile = cpu > 1
    ctx = await b.new_context(viewport={'width': 390, 'height': 844} if mobile else {'width': 1280, 'height': 800},
                              device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile)
    await ctx.add_init_script(INIT)
    pg = await ctx.new_page()
    await stub_tiles(pg)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    cdp = await ctx.new_cdp_session(pg)
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': cpu})
    url = f'{BASE}?densidade={n}&render={mode}' if n else BASE
    await pg.goto(url, wait_until='load')
    ready = await pg.evaluate(READY_JS, n)
    await pg.wait_for_timeout(800)
    dom = await pg.evaluate("document.getElementsByTagName('*').length")
    heap = await pg.evaluate("performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : null")
    pan = await pg.evaluate(PAN_JS, 3000)
    zoom = await pg.evaluate(ZOOM_JS)
    if shots:
        for z, tag in [(12, 'z12'), (14.5, 'z14'), (16.3, 'z16')]:
            await pg.evaluate(f"(async()=>{{const m=window.__fomoMap;m.jumpTo({{center:[-46.684,-23.566],zoom:{z}}});await new Promise(r=>setTimeout(r,900));}})()")
            await pg.wait_for_timeout(400)
            await pg.screenshot(path=f'/home/claude/e1lab/{"390" if mobile else "1280"}-{n}-{mode}-{tag}.jpg', type='jpeg', quality=72)
    await ctx.close()
    return {'lugares': n, 'modo': 'GPU' if mode == 'gl' else 'HTML', 'cpu': f'{cpu}x', 'prontoMs': ready, 'elementosDOM': dom,
            'heapMB': heap, 'arrastar': pan, 'zoom': zoom, 'erros': errs[:3]}

async def main():
    plan = json.loads(sys.argv[1])
    out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'])
        for n, mode, cpu, shots in plan:
            r = await scenario(b, n, mode, cpu, shots)
            print(json.dumps(r, ensure_ascii=False), flush=True)
            out.append(r)
        await b.close()
    json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
if __name__ == "__main__": asyncio.run(main())
