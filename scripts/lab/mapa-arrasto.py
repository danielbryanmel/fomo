# Mapa · arraste REAL de ponteiro (mousedown → 60 moves → mouseup, 4 vezes): "moveend" só ao soltar, como o dedo.
# Substitui o panBy-por-quadro de mapa-desempenho.py, que dispara "moveend" (e a busca da região) em TODO quadro.
# Uso: DPR=3 python3 scripts/lab/mapa-arrasto.py http://localhost:8780/ 4 ["css de experimento"]
# Renderização por software (SwiftShader): números absolutos são pessimistas; compare versões no mesmo ambiente.
# Arraste REAL (ponteiro: mousedown → moves → mouseup), como o dedo: 'moveend' só no fim.
# Compara com o método antigo (panBy sem animação a cada quadro, que dispara 'moveend' em TODO quadro).
import asyncio, json, sys
from playwright.async_api import async_playwright
URL = sys.argv[1]; CPU = float(sys.argv[2]); OUT = None; CSS = sys.argv[3] if len(sys.argv) > 3 else ''  # CSS opcional: experimento A/B
INIT = "localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');"
METER = """() => { window.__f = { n: 0, long: 0, worst: 0, last: performance.now(), on: true, ends: 0, renders: 0 };
  window.__fomoMap.on('moveend', () => window.__f.ends++);
  const step = (t) => { const f = window.__f; const dt = t - f.last; f.last = t; f.n++; if (dt > 50) f.long++; f.worst = Math.max(f.worst, dt); if (f.on) requestAnimationFrame(step); };
  requestAnimationFrame(step); window.__f.t0 = performance.now(); }"""
STOP = """() => { const f = window.__f; f.on = false; const s = (performance.now() - f.t0) / 1000; return { fps: +(f.n / s).toFixed(1), quadrosLentos: f.long, piorQuadroMs: Math.round(f.worst), moveend: f.ends }; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=int(__import__('os').environ.get('DPR','2')))
        await pg.add_init_script(INIT)
        async def stub(route): await route.fulfill(status=204)
        await pg.route('**/tiles.openfreemap.org/**', stub); await pg.route('**/fonts.openfreemap.org/**', stub)
        await pg.goto(URL); await pg.wait_for_timeout(5000)
        if CSS: await pg.add_style_tag(content=CSS)
        await pg.evaluate("() => window.__fomoMap.jumpTo({ center: [-46.672, -23.562], zoom: 13 })"); await pg.wait_for_timeout(800)
        cdp = await pg.context.new_cdp_session(pg)
        await cdp.send('Emulation.setCPUThrottlingRate', {'rate': CPU})
        await pg.evaluate(METER)
        # 4 arrastes de ~1 s cada, 60 passos, no meio do mapa (acima da folha)
        for k in range(4):
            x0, y0 = 195, 420; await pg.mouse.move(x0, y0); await pg.mouse.down()
            for i in range(60):
                d = (i + 1) * 2 * (1 if k % 2 == 0 else -1)
                await pg.mouse.move(x0 + d, y0 + d / 2)
            await pg.mouse.up(); await pg.wait_for_timeout(150)
        r = await pg.evaluate(STOP)
        dom = await pg.evaluate("() => document.querySelectorAll('*').length")
        r['elementosDOM'] = dom
        print(json.dumps(r))
        if OUT: await pg.screenshot(path=OUT, type='jpeg', quality=72)
        await b.close()
asyncio.run(main())
