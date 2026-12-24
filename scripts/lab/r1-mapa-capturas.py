# R1 · Capturas e checagens do mapa (axe, alvos < 44, etiquetas na borda) em 390/1280, escuro/claro.
# Uso: python3 scripts/lab/r1-mapa-capturas.py <porta> <antes|depois|reduzido> (build com EXPO_PUBLIC_LAB=1 servido por scripts/lab/servir.mjs).
# Precisa do axe-core em /tmp/axe/node_modules/axe-core (npm i axe-core --prefix /tmp/axe).
import json, sys, re
from playwright.sync_api import sync_playwright
OUT='/tmp/r1-capturas'; import os; os.makedirs(OUT,exist_ok=True)
AXE=open('/tmp/axe/node_modules/axe-core/axe.min.js').read()
PORT=int(sys.argv[1]) if len(sys.argv)>1 else 8783
TAG=sys.argv[2] if len(sys.argv)>2 else 'depois'
res={}
def init(theme): return f"localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');localStorage.setItem('fomo.theme.v1','{theme}');"
def stub(route): route.fulfill(status=204, body='')
def axe(pg):
    pg.add_script_tag(content=AXE)
    return pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']});return r.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>({id:v.id,n:v.nodes.length,t:v.nodes.slice(0,3).map(x=>x.target.join(' ').slice(-80))}))}")
def small(pg):
    return pg.evaluate("""()=>[...document.querySelectorAll('[role=button],button,[role=link],a[href],input')].filter(e=>e.offsetParent&&!e.closest('.maplibregl-marker')).map(e=>{const r=e.getBoundingClientRect();return {l:(e.getAttribute('aria-label')||e.innerText||e.placeholder||'').trim().slice(0,40),w:Math.round(r.width),h:Math.round(r.height)}}).filter(x=>(x.w<44||x.h<44)&&x.w>0)""")
def edges(pg):
    return pg.evaluate("""()=>{const m=document.querySelector('.fomo-map');if(!m)return null;const b=m.getBoundingClientRect();return [...document.querySelectorAll('.fomo-pin-label')].filter(l=>l.offsetParent&&getComputedStyle(l).visibility!=='hidden').map(l=>{const r=l.getBoundingClientRect();return {t:l.innerText.slice(0,24),l:Math.round(r.left),r:Math.round(r.right)}}).filter(x=>x.r>b.right-2||x.l<b.left+2)}""")
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w,h in [(390,844),(1280,800)]:
        for theme in ['dark','light']:
            ctx=b.new_context(viewport={'width':w,'height':h}, reduced_motion='reduce' if TAG=='reduzido' else 'no-preference')
            ctx.add_init_script(init(theme)); ctx.route('**tiles.openfreemap.org/**', stub)
            pg=ctx.new_page(); base=f'http://127.0.0.1:{PORT}'
            pg.goto(base+'/',wait_until='networkidle'); pg.wait_for_timeout(3500)
            k=f'{w}-{theme}'
            pg.screenshot(path=f'{OUT}/{TAG}-mapa-{k}.png')
            if w==390:
                res[k]={'axe':axe(pg),'small':small(pg),'edges':edges(pg)}
            if TAG!='depois': ctx.close(); continue
            # lugar tocado (primeiro cartão ao vivo)
            card=pg.locator('[aria-label*="Lotado"], [aria-label*="Cheio"]').first
            try:
                card.click(timeout=4000); pg.wait_for_timeout(1200)
                pg.screenshot(path=f'{OUT}/{TAG}-lugar-{k}.png')
                if w==390: res[k+'-lugar']={'axe':axe(pg),'small':small(pg)}
                pg.get_by_role('button',name='Fechar').first.click(); pg.wait_for_timeout(800)
            except Exception as e: res[k+'-lugar-erro']=str(e)[:200]
            if w==390:
                inp=pg.get_by_label('Buscar lugar por nome ou bairro')
                inp.click(); inp.type('bar'); pg.wait_for_timeout(1800)
                pg.screenshot(path=f'{OUT}/{TAG}-busca-{k}.png')
                res[k+'-busca']={'axe':axe(pg)}
                pg.get_by_role('button',name='Cancelar').click(); pg.wait_for_timeout(1000)
                pg.get_by_role('button',name=re.compile(r'^Agora')).first.click(); pg.wait_for_timeout(1500)
                pg.screenshot(path=f'{OUT}/{TAG}-agora-{k}.png')
                pg.get_by_role('button',name=re.compile(r'^Agora')).first.click(); pg.wait_for_timeout(800)
                # zooms com a base sintética
                for n in [3000,9000]:
                    pg.goto(base+f'/?densidade={n}',wait_until='networkidle'); pg.wait_for_timeout(3500)
                    for z in [12,14,16]:
                        pg.evaluate(f"()=>window.__fomoMap&&window.__fomoMap.jumpTo({{zoom:{z}}})"); pg.wait_for_timeout(1600)
                        pg.screenshot(path=f'{OUT}/{TAG}-dens{n}-z{z}-{k}.png')
                        res[f'{k}-d{n}-z{z}-edges']=edges(pg)
                # sem relatos: leva o mapa para longe dos lugares
                pg.goto(base+'/',wait_until='networkidle'); pg.wait_for_timeout(3000)
                pg.evaluate("()=>window.__fomoMap&&window.__fomoMap.jumpTo({center:[-46.50,-23.70],zoom:14})"); pg.wait_for_timeout(3500)
                pg.screenshot(path=f'{OUT}/{TAG}-vazio-{k}.png')
            ctx.close()
    b.close()
json.dump(res,open(f'{OUT}/{TAG}.json','w'),indent=1,ensure_ascii=False); print('ok')
