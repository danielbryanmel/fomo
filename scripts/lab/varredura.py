# Varredura de todas as telas (build de laboratório, dados de demonstração): axe (sérios/críticos), alvos de toque
# menores que 44 px, rolagem horizontal e captura de tela. Serve para acessibilidade E para a auditoria visual.
# Uso: python3 scripts/lab/varredura.py <porta> <saída> [larguras=390,1280] [temas=dark,light]
# CENARIO=conta-nova: mesma varredura com a conta recém-criada (src/mocks/scenario.ts): estados vazios de feed, perfil,
# mensagens, grupos, notificações e salvos, mais a primeira abertura do app (sem a apresentação já vista).
import json, os, sys
from playwright.sync_api import sync_playwright

PORT = int(sys.argv[1]); OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
WIDTHS = [int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else '390,1280').split(',')]
THEMES = (sys.argv[4] if len(sys.argv) > 4 else 'dark,light').split(',')
AXE = open('/tmp/axe/node_modules/axe-core/axe.min.js').read()
VENUE = '1ee51640-4e9a-5c44-a77d-2fec2a6f8d14'
ROTAS = ['/', '/feed', '/saved', '/profile', '/publish', '/aqui', f'/venue/{VENUE}', '/event/e-1', '/checkin/e-1',
         '/report/e-1', '/u/lia.noturna', '/notifications', '/messages', '/people', '/settings', '/preferencias',
         '/hall', '/memories', '/convidar', '/suggest', '/legal', '/feedback', '/group/g-1', '/onboarding', '/design-system',
         # telas que estavam fora da varredura (sprint RC)
         '/excluir-conta', '/compose', '/group/new', '/messages/new-group', '/reputation', '/retrospectiva', '/story/new']

CENARIO = os.environ.get('CENARIO', '')
if CENARIO and CENARIO != 'conta-nova': sys.exit(f'cenário desconhecido: {CENARIO}')
PREFIXO = 'nova-' if CENARIO else ''
def init(t, primeira=False):
    js = f"localStorage.setItem('fomo.theme.v1','{t}');"
    if not primeira: js += "localStorage.setItem('fomo.onboarding.v1','done');localStorage.setItem('fomo.intro.v1','1');"
    if CENARIO: js += f"sessionStorage.setItem('fomo.lab.cenario','{CENARIO}');"
    return js
AXE_JS = """async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','best-practice']});
 return r.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,
 exemplos:v.nodes.slice(0,2).map(x=>x.html.slice(0,110))}))}"""
SMALL_JS = """()=>[...document.querySelectorAll('[role=button],button,[role=link],a[href],[role=tab],[role=radio],[role=checkbox],[role=switch],input')]
 .filter(e=>e.offsetParent&&!e.closest('.maplibregl-marker,.maplibregl-ctrl-attrib'))
 .map(e=>{const r=e.getBoundingClientRect();return {l:(e.getAttribute('aria-label')||e.innerText||e.placeholder||'').trim().slice(0,32),w:Math.round(r.width),h:Math.round(r.height)}})
 .filter(x=>x.w>0&&(x.w<44||x.h<44))"""
res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    # (rota, primeira abertura?) — no cenário conta nova, a primeira abertura do app entra também
    PASSOS = [(r, False) for r in ROTAS] + ([('/', True)] if CENARIO else [])
    for w in WIDTHS:
        for t in THEMES:
          for primeira in sorted({p for _, p in PASSOS}):
            ctx = b.new_context(viewport={'width': w, 'height': 844 if w < 600 else 800})
            ctx.add_init_script(init(t, primeira)); ctx.route('**tiles.openfreemap.org/**', lambda r: r.fulfill(status=204, body=''))
            pg = ctx.new_page()
            for rota in [r for r, p in PASSOS if p == primeira]:
                nome = 'primeira-abertura' if primeira else (rota.strip('/').replace('/', '_') or 'mapa')[:40]
                k = f'{PREFIXO}{w}-{t}-{nome}'
                try:
                    pg.goto(f'http://127.0.0.1:{PORT}{rota}', wait_until='networkidle', timeout=20000); pg.wait_for_timeout(1800)
                    pg.screenshot(path=f'{OUT}/{k}.png')
                    if CENARIO and not pg.evaluate("()=>document.body.innerText.includes('conta nova')"):
                        raise RuntimeError('selo do cenário não apareceu: a tela pode estar com os dados de demonstração normais')
                    pg.add_script_tag(content=AXE)
                    res[k] = {'axe': pg.evaluate(AXE_JS), 'pequenos': pg.evaluate(SMALL_JS),
                              'rolagemLateral': pg.evaluate("()=>document.documentElement.scrollWidth>innerWidth+1"),
                              'titulo': pg.evaluate("()=>document.title")}
                except Exception as e:
                    res[k] = {'erro': str(e)[:160]}
            ctx.close()
    b.close()
json.dump(res, open(f'{OUT}/varredura{"-" + CENARIO if CENARIO else ""}.json', 'w'), indent=1, ensure_ascii=False)
tot = {}
for k, v in res.items():
    for a in v.get('axe', []): tot[a['id']] = tot.get(a['id'], 0) + a['n']
print('telas', len(res), 'axe sérios/críticos por regra', tot)
print('telas com alvos < 44:', sum(1 for v in res.values() if v.get('pequenos')), '| rolagem lateral:', [k for k, v in res.items() if v.get('rolagemLateral')])
