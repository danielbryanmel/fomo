# R4 · Salvar lugar no navegador (modo demonstração): salvar pelo cartão do mapa, ver em "Quero ir", tirar. + axe.
# Uso: python3 scripts/lab/salvar-lugar.py <porta> <saída>
import json, os, re, sys
from playwright.sync_api import sync_playwright
PORT, OUT = int(sys.argv[1]), sys.argv[2]; os.makedirs(OUT, exist_ok=True)
AXE = open('/tmp/axe/node_modules/axe-core/axe.min.js').read()
def axe(pg):
    pg.add_script_tag(content=AXE)
    return pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']});return r.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>v.id)}")
res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for t in ['dark', 'light']:
        c = b.new_context(viewport={'width': 390, 'height': 844})
        c.add_init_script(f"localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');localStorage.setItem('fomo.theme.v1','{t}');")
        c.route('**tiles.openfreemap.org/**', lambda r: r.fulfill(status=204, body=''))
        pg = c.new_page(); base = f'http://127.0.0.1:{PORT}'
        pg.goto(base + '/', wait_until='networkidle'); pg.wait_for_timeout(3000)
        pg.locator('[aria-label*="Lotado"]').first.click(); pg.wait_for_timeout(1200)
        btn = pg.get_by_role('button', name='Salvar lugar')
        r = {'botao': btn.count()}
        btn.click(); pg.wait_for_timeout(800)
        r['depoisDeSalvar'] = pg.get_by_role('button', name='Tirar dos salvos').count()
        pg.screenshot(path=f'{OUT}/{t}-cartao-salvo.png'); r['axeCartao'] = axe(pg)
        pg.get_by_role('tab', name=re.compile('Quero ir')).click(); pg.wait_for_timeout(1500)
        pg.screenshot(path=f'{OUT}/{t}-quero-ir.png')
        r['abaLugares'] = pg.get_by_role('tab', name=re.compile(r'^Lugares')).count()
        r['texto'] = pg.evaluate("()=>document.body.innerText.slice(0,260)")
        r['axeQueroIr'] = axe(pg)
        pg.get_by_role('tab', name='Explorar').click(); pg.wait_for_timeout(1500)
        pg.locator('[aria-label*="Lotado"]').first.click(); pg.wait_for_timeout(1000)
        pg.get_by_role('button', name='Tirar dos salvos').click(); pg.wait_for_timeout(800)
        r['depoisDeTirar'] = pg.get_by_role('button', name='Salvar lugar').count()
        r['chamadas'] = pg.evaluate("()=>window.__fomoMockCalls||{}")
        res[t] = r; c.close()
    b.close()
json.dump(res, open(f'{OUT}/resultado.json', 'w'), indent=1, ensure_ascii=False)
print(json.dumps(res, ensure_ascii=False, indent=1))
