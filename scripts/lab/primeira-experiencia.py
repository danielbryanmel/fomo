# Primeira experiência: capturas antes/depois (aparelho "novo", sem nada salvo) + axe.
# Uso: python3 scripts/lab/primeira-experiencia.py <porta-antes> <porta-depois> <saída>
import json, os, sys
from playwright.sync_api import sync_playwright
PA, PD, OUT = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]; os.makedirs(OUT, exist_ok=True)
AXE = open('/tmp/axe/node_modules/axe-core/axe.min.js').read()
def axe(pg):
    pg.add_script_tag(content=AXE)
    return pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']});return r.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>v.id)}")
res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for tag, port in [('antes', PA), ('depois', PD)]:
        base = f'http://127.0.0.1:{port}'
        for t in ['dark', 'light']:
            # 1) aparelho novo: abertura → introdução (todos os passos)
            c = b.new_context(viewport={'width': 390, 'height': 844}, color_scheme=t)
            c.add_init_script(f"localStorage.setItem('fomo.theme.v1','{t}');")
            c.route('**tiles.openfreemap.org/**', lambda r: r.fulfill(status=204, body=''))
            pg = c.new_page(); pg.goto(base + '/', wait_until='networkidle'); pg.wait_for_timeout(2500)
            pg.mouse.click(195, 420); pg.wait_for_timeout(1200)  # pula a abertura do logo
            passos = []
            for i in range(6):
                pg.screenshot(path=f'{OUT}/{tag}-{t}-intro-{i}.png')
                passos.append({'texto': pg.evaluate("()=>document.body.innerText.slice(0,240)"), 'axe': axe(pg)})
                btn = pg.get_by_role('button', name='Continuar')
                if btn.count() == 0:
                    btn = pg.get_by_role('button', name='Começar')
                    if btn.count(): btn.first.click(); pg.wait_for_timeout(2500)
                    break
                btn.first.click(); pg.wait_for_timeout(900)
            # 2) mapa logo depois da introdução, numa área sem relato
            pg.evaluate("()=>window.__fomoMap&&window.__fomoMap.jumpTo({center:[-46.50,-23.70],zoom:14})"); pg.wait_for_timeout(3500)
            pg.screenshot(path=f'{OUT}/{tag}-{t}-mapa-vazio.png')
            res[f'{tag}-{t}'] = {'passos': len(passos), 'introducao': passos, 'mapaVazio': pg.evaluate("()=>document.body.innerText.slice(0,500)"), 'axeMapa': axe(pg)}
            c.close()
        # 3) "Tô aqui" com a localização bloqueada
        c = b.new_context(viewport={'width': 390, 'height': 844}); c.add_init_script("localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');")
        pg = c.new_page(); pg.goto(base + '/aqui', wait_until='networkidle'); pg.wait_for_timeout(2500)
        pg.screenshot(path=f'{OUT}/{tag}-aqui-sem-localizacao.png'); res[f'{tag}-aqui'] = pg.evaluate("()=>document.body.innerText.slice(0,300)")
        c.close()
    b.close()
json.dump(res, open(f'{OUT}/resultado.json', 'w'), indent=1, ensure_ascii=False)
for k, v in res.items():
    print(k, json.dumps(v, ensure_ascii=False)[:600])
