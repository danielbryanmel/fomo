# R3 · Ficha do lugar: capturas por estado (antes = R2a, depois = esta branch) + axe. Build de laboratório (demonstração).
# Uso: python3 scripts/lab/r3-ficha.py <porta-antes> <porta-depois>
import json, os, sys
from playwright.sync_api import sync_playwright
OUT='/tmp/r3-capturas'; os.makedirs(OUT, exist_ok=True)
AXE=open('/tmp/axe/node_modules/axe-core/axe.min.js').read()
PA, PD = int(sys.argv[1]), int(sys.argv[2])
CASOS = {  # estados reais do modo demonstração
  'ao-vivo-amigos': '1ee51640-4e9a-5c44-a77d-2fec2a6f8d14',  # Espaço Unimed: Lotado há 5 min, amigos
  'tranquilo': '8d98f65b-cb0d-546d-a4b7-68564aa0b2cc',       # Bec Bar: Tranquilo há 25 min
  'vazio': 'c360fdd3-e042-511c-9005-d1fde90e7af0',           # Backyard: Vazio, ponto aproximado
  'quieto': 'e75fe71e-51b9-5bef-aee8-717cb36dc5ca',          # Pitico: sem relato
}
def init(t): return f"localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');localStorage.setItem('fomo.theme.v1','{t}');"
def axe(pg):
    pg.add_script_tag(content=AXE)
    return pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']});return r.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>({id:v.id,n:v.nodes.length,html:v.nodes[0].html.slice(0,90)}))}")
res={}
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for tag,port in [('antes',PA),('depois',PD)]:
        for theme in ['dark','light']:
            for nome,vid in CASOS.items():
                if theme=='light' and nome not in ('ao-vivo-amigos','quieto'): continue
                c=b.new_context(viewport={'width':390,'height':844}); c.add_init_script(init(theme))
                pg=c.new_page(); pg.goto(f'http://127.0.0.1:{port}/venue/{vid}',wait_until='networkidle'); pg.wait_for_timeout(2500)
                pg.screenshot(path=f'{OUT}/{tag}-{nome}-{theme}.png')
                k=f'{tag}-{nome}-{theme}'
                res[k]={'axe':axe(pg),'toAquiVisivel':pg.evaluate("()=>{const b=[...document.querySelectorAll('[role=button]')].find(e=>/^Tô aqui/.test(e.innerText.trim()));if(!b)return null;const r=b.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0}")}
                if tag=='depois' and theme=='dark' and nome=='ao-vivo-amigos':
                    pg.mouse.wheel(0,1400); pg.wait_for_timeout(800); pg.screenshot(path=f'{OUT}/{tag}-{nome}-rolado.png')
                c.close()
    # telas pequenas: 320 px
    c=b.new_context(viewport={'width':320,'height':640}); c.add_init_script(init('dark')); pg=c.new_page()
    pg.goto(f'http://127.0.0.1:{PD}/venue/{CASOS["ao-vivo-amigos"]}',wait_until='networkidle'); pg.wait_for_timeout(2500)
    pg.screenshot(path=f'{OUT}/depois-320.png'); res['depois-320-overflowX']=pg.evaluate("()=>document.documentElement.scrollWidth>innerWidth")
    b.close()
json.dump(res,open(f'{OUT}/resultado.json','w'),indent=1,ensure_ascii=False)
print(json.dumps(res,ensure_ascii=False,indent=0)[:3000])
