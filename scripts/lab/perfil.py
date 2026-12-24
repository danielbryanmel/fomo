# R6 · Perfil: capturas antes/depois (meu perfil e perfil de outra pessoa) + axe.
# Uso: python3 scripts/lab/perfil.py <porta-antes> <porta-depois> <saída>
import json, os, sys
from playwright.sync_api import sync_playwright
PA, PD, OUT = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]; os.makedirs(OUT, exist_ok=True)
AXE = open('/tmp/axe/node_modules/axe-core/axe.min.js').read()
res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for tag, port in [('antes', PA), ('depois', PD)]:
        for t in ['dark', 'light']:
            for rota in ['/profile', '/u/lia.noturna']:
                c = b.new_context(viewport={'width': 390, 'height': 844})
                c.add_init_script(f"localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');localStorage.setItem('fomo.theme.v1','{t}');")
                pg = c.new_page(); pg.goto(f'http://127.0.0.1:{port}{rota}', wait_until='networkidle'); pg.wait_for_timeout(2200)
                k = f"{tag}-{t}-{rota.strip('/').replace('/', '_')}"
                pg.screenshot(path=f'{OUT}/{k}.png')
                pg.screenshot(path=f'{OUT}/{k}-inteiro.png', full_page=True)
                pg.add_script_tag(content=AXE)
                res[k] = {'axe': pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']});return r.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>v.id)}"),
                          'texto': pg.evaluate("()=>document.body.innerText.slice(0,400)")}
                c.close()
    b.close()
json.dump(res, open(f'{OUT}/resultado.json', 'w'), indent=1, ensure_ascii=False)
for k, v in res.items(): print(k, v['axe'], v['texto'][:220].replace('\n', ' | '))
