# R5 · Feed "Agora": capturas antes/depois + axe. Uso: python3 scripts/lab/feed-agora.py <porta-antes> <porta-depois> <saída>
import json, os, sys
from playwright.sync_api import sync_playwright
PA, PD, OUT = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]; os.makedirs(OUT, exist_ok=True)
AXE = open('/tmp/axe/node_modules/axe-core/axe.min.js').read()
def init(t): return f"localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');localStorage.setItem('fomo.theme.v1','{t}');"
res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for tag, port in [('antes', PA), ('depois', PD)]:
        for w, t, geo in [(390, 'dark', None), (390, 'light', None), (1280, 'dark', None), (390, 'dark', {'latitude': -23.70, 'longitude': -46.50})]:
            kw = {'viewport': {'width': w, 'height': 844 if w < 600 else 800}}
            if geo: kw.update(geolocation=geo, permissions=['geolocation'])
            c = b.new_context(**kw); c.add_init_script(init(t))
            if geo: c.add_init_script("localStorage.setItem('fomo.loc.granted','1')")
            pg = c.new_page(); pg.goto(f'http://127.0.0.1:{port}/feed', wait_until='networkidle'); pg.wait_for_timeout(2500)
            k = f'{tag}-{w}-{t}' + ('-longe' if geo else '')
            pg.screenshot(path=f'{OUT}/{k}.png')
            pg.add_script_tag(content=AXE)
            res[k] = {'texto': pg.evaluate("()=>document.body.innerText.slice(0,500)"),
                      'axe': pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']});return r.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>v.id)}")}
            c.close()
    b.close()
json.dump(res, open(f'{OUT}/resultado.json', 'w'), indent=1, ensure_ascii=False)
for k, v in res.items(): print(k, v['axe'], v['texto'][:300].replace('\n', ' | '))
