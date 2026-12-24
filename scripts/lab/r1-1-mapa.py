# R1.1 · Refino do mapa: capturas antes/depois e medições no navegador (build de laboratório, dados de demonstração).
# Uso: python3 scripts/lab/r1-1-mapa.py <porta-antes> <porta-depois>
#   antes  = build da R2a (fomo2/r2a-presenca-sequencial), depois = build desta branch; ambos com EXPO_PUBLIC_LAB=1.
# Mede: altura da folha recolhida (com e sem relato), tamanho dos pins conhecidos por zoom, raio dos agrupamentos,
# nome cortado no carrossel, chip "Agora", barra de abas (tablist, rótulo, "+"), consultas de área após arrastes, axe.
import json, os, re, sys
from playwright.sync_api import sync_playwright

OUT = '/tmp/r11-capturas'; os.makedirs(OUT, exist_ok=True)
AXE = open('/tmp/axe/node_modules/axe-core/axe.min.js').read()
PA, PD = int(sys.argv[1]), int(sys.argv[2])
res = {}

def init(theme): return f"localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');localStorage.setItem('fomo.theme.v1','{theme}');"
def stub(route): route.fulfill(status=204, body='')
def axe(pg):
    pg.add_script_tag(content=AXE)
    return pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']});return r.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>({id:v.id,n:v.nodes.length,t:v.nodes.slice(0,3).map(x=>x.target.join(' ').slice(-80))}))}")

MEASURE = r"""()=>{
  const q=(s)=>[...document.querySelectorAll(s)];
  const vh=innerHeight;
  // folha: o bloco com a alça (handle) mais alto que esteja visível
  const sheet=q('[data-testid="sheet"], [aria-label="Bottom Sheet"]').map(e=>e.getBoundingClientRect()).filter(r=>r.height>0)[0];
  const tab=q('[role=tablist]')[0];
  const tabs=q('[role=tab]').map(t=>({l:t.getAttribute('aria-label'),sel:t.getAttribute('aria-selected'),fs:getComputedStyle(t.querySelector('div[dir],div')||t).fontSize}));
  const tabLabelFs=q('[role=tab] div').filter(d=>d.children.length===0&&d.innerText.trim()).map(d=>getComputedStyle(d).fontSize);
  const plus=q('[aria-label="Publicar"]')[0];
  const known=q('.fomo-live.none .d').filter(d=>d.offsetParent).map(d=>Math.round(d.getBoundingClientRect().width));
  const liveP=q('.fomo-live:not(.none) .d').filter(d=>d.offsetParent).map(d=>Math.round(d.getBoundingClientRect().width));
  const chip=q('[role=button]').map(e=>e.innerText.trim()).find(t=>/^Agora/.test(t));
  const ticker=q('[role=button]').map(e=>e.getAttribute('aria-label')||'').find(t=>/ao vivo|com relato|Ninguém contou/.test(t));
  const cards=q('[role=button]').filter(e=>/agora|há|min/.test(e.getAttribute('aria-label')||'')&&e.getBoundingClientRect().width>=220&&e.getBoundingClientRect().width<=260);
  const cut=cards.map(c=>{const n=c.querySelector('div[dir] , div');const t=[...c.querySelectorAll('div')].find(d=>d.children.length===0&&d.innerText.trim());return t?{t:t.innerText,cut:t.scrollWidth>t.clientWidth+1||t.scrollHeight>t.clientHeight+1}:null}).filter(Boolean);
  return {vh, tablist:!!tab, tabs:tabs.length, tabLabelFs:[...new Set(tabLabelFs)], plusBg: plus?getComputedStyle(plus).backgroundColor:null,
    known:{n:known.length,sizes:[...new Set(known)]}, live:{n:liveP.length,sizes:[...new Set(liveP)]}, chip, ticker, cardsCut:cut};
}"""

def sheet_top(pg):
    # topo da folha = topo do campo de busca menos o cabeçalho (medido pelo input, estável nas duas versões)
    return pg.evaluate("()=>{const i=document.querySelector('input[aria-label=\"Buscar lugar por nome ou bairro\"]');if(!i)return null;const r=i.getBoundingClientRect();const bar=document.querySelector('[role=tablist]')||[...document.querySelectorAll('div')].find(d=>/Mapa/.test(d.innerText)&&d.getBoundingClientRect().top>innerHeight-90);const bt=bar?bar.getBoundingClientRect().top:innerHeight;return {searchTop:Math.round(r.top),barTop:Math.round(bt),visibleSheet:Math.round(bt-r.top)}}")

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for tag, port in [('antes', PA), ('depois', PD)]:
        base = f'http://127.0.0.1:{port}'
        for w, h in [(390, 844), (1280, 800)]:
            for theme in ['dark', 'light']:
                ctx = b.new_context(viewport={'width': w, 'height': h})
                ctx.add_init_script(init(theme)); ctx.route('**tiles.openfreemap.org/**', stub)
                pg = ctx.new_page()
                pg.goto(base + '/', wait_until='networkidle'); pg.wait_for_timeout(3500)
                k = f'{tag}-{w}-{theme}'
                pg.screenshot(path=f'{OUT}/{k}-mapa.png')
                if w == 390 and theme == 'dark':
                    r = {'mapa': pg.evaluate(MEASURE), 'folha': sheet_top(pg), 'axe': axe(pg)}
                    # zoom baixo: pins conhecidos
                    pg.evaluate("()=>window.__fomoMap&&window.__fomoMap.jumpTo({zoom:12.5})"); pg.wait_for_timeout(1500)
                    r['z12'] = pg.evaluate(MEASURE)['known']; pg.screenshot(path=f'{OUT}/{k}-z12.png')
                    pg.evaluate("()=>window.__fomoMap&&window.__fomoMap.jumpTo({zoom:14.5})"); pg.wait_for_timeout(1500)
                    r['z14'] = pg.evaluate(MEASURE)['known']
                    # sem relato: longe dos lugares → folha baixa
                    pg.evaluate("()=>window.__fomoMap&&window.__fomoMap.jumpTo({center:[-46.50,-23.70],zoom:14})"); pg.wait_for_timeout(3500)
                    r['folhaVazia'] = sheet_top(pg); pg.screenshot(path=f'{OUT}/{k}-vazio.png')
                    # lugar tocado
                    pg.goto(base + '/', wait_until='networkidle'); pg.wait_for_timeout(3000)
                    try:
                        pg.locator('[aria-label*="Lotado"], [aria-label*="Cheio"]').first.click(timeout=4000); pg.wait_for_timeout(1300)
                        pg.screenshot(path=f'{OUT}/{k}-lugar.png'); r['lugarAxe'] = axe(pg)
                        pg.get_by_role('button', name='Fechar').first.click(); pg.wait_for_timeout(700)
                    except Exception as e: r['lugarErro'] = str(e)[:160]
                    # lista (folha a 88%)
                    try:
                        pg.locator('[aria-label*="ao vivo"], [aria-label*="Ninguém contou"], [aria-label*="com relato"]').first.click(timeout=3000); pg.wait_for_timeout(1500)
                        pg.screenshot(path=f'{OUT}/{k}-lista.png'); r['listaAxe'] = axe(pg)
                    except Exception as e: r['listaErro'] = str(e)[:160]
                    # consultas de área: 6 arrastes curtos (dentro da área já buscada) + 1 longe + voltar
                    pg.goto(base + '/', wait_until='networkidle'); pg.wait_for_timeout(3500)
                    pg.evaluate("()=>{window.__moves=0;window.__fomoMap&&window.__fomoMap.on('moveend',()=>window.__moves++);window.__fomoMockCalls=window.__fomoMockCalls||{};window.__c0=window.__fomoMockCalls.liveInBounds||0}")
                    for dx, dy in [(30, 0), (-30, 10), (20, -20), (-20, 20), (10, 0), (-10, -10)]:
                        pg.evaluate(f"()=>window.__fomoMap.panBy([{dx},{dy}],{{animate:false}})"); pg.wait_for_timeout(700)
                    small = pg.evaluate("()=>({moves:window.__moves,calls:(window.__fomoMockCalls.liveInBounds||0)-window.__c0})")
                    pg.evaluate("()=>window.__fomoMap.panBy([900,0],{animate:false})"); pg.wait_for_timeout(900)
                    far = pg.evaluate("()=>({moves:window.__moves,calls:(window.__fomoMockCalls.liveInBounds||0)-window.__c0})")
                    r['consultas'] = {'arrastesCurtos': small, 'depoisDeUmLongo': far}
                    res[k] = r
                ctx.close()
        # zoom de densidade (só 390 escuro): 69 (sem parâmetro), 1k, 3k, 9k
        ctx = b.new_context(viewport={'width': 390, 'height': 844}); ctx.add_init_script(init('dark')); ctx.route('**tiles.openfreemap.org/**', stub)
        pg = ctx.new_page()
        for n in [0, 1000, 3000, 9000]:
            pg.goto(base + (f'/?densidade={n}' if n else '/'), wait_until='networkidle'); pg.wait_for_timeout(3500)
            for z in [12, 14, 16]:
                pg.evaluate(f"()=>window.__fomoMap&&window.__fomoMap.jumpTo({{zoom:{z}}})"); pg.wait_for_timeout(1500)
                pg.screenshot(path=f'{OUT}/{tag}-dens{n or 69}-z{z}.png')
        ctx.close()
    b.close()
json.dump(res, open(f'{OUT}/resultado.json', 'w'), indent=1, ensure_ascii=False)
print(json.dumps(res, indent=1, ensure_ascii=False)[:6000])
