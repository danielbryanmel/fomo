"""R2a · Teste de navegador do fluxo Tô aqui → Como tá? → relato enviado, no modo de demonstração (sem servidor).

Uso: build com EXPO_PUBLIC_LAB=1 e sem Supabase, servido por scripts/lab/servir.mjs; depois
  python3 scripts/lab/r2a-presenca.py http://127.0.0.1:8784 /tmp/r2a
Precisa do axe-core em /tmp/axe/node_modules/axe-core (npm i axe-core --prefix /tmp/axe).

Conta: toques do fluxo, leituras de localização (watchPosition/getCurrentPosition), chamadas de check-in e de relato
(contadores do modo de demonstração em window.__fomoMockCalls) e simula falhas por window.__fomoMockFail.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8784'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/r2a'
os.makedirs(OUT, exist_ok=True)
AXE = open('/tmp/axe/node_modules/axe-core/axe.min.js').read()
GALPAO = {'latitude': -23.5253, 'longitude': -46.6669}  # e-1 "Baile da Lua" (Galpão 33), acontecendo agora no mock
LONGE = {'latitude': -23.5900, 'longitude': -46.6800}   # ~7 km

INIT = """
localStorage.setItem('fomo.onboarding.v1','done'); localStorage.setItem('fomo.intro.v1','1');
localStorage.setItem('fomo.theme.v1', '%s');
window.__geoCalls = 0;
(() => { const g = navigator.geolocation; if (!g) return;
  for (const k of ['watchPosition', 'getCurrentPosition']) { const f = g[k].bind(g); g[k] = (...a) => { window.__geoCalls++; return f(...a); }; }
  if (%s) { const err = (cb) => setTimeout(() => cb && cb({ code: 2, message: 'unavailable', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }), 50);
    g.watchPosition = (ok, ko) => { window.__geoCalls++; err(ko); return 1; }; g.getCurrentPosition = (ok, ko) => { window.__geoCalls++; err(ko); }; g.clearWatch = () => {}; }
})();
"""

res = {'casos': {}}


def axe(pg):
    pg.add_script_tag(content=AXE)
    return pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']});return r.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>({id:v.id,n:v.nodes.length,t:v.nodes.slice(0,2).map(x=>x.target.join(' ').slice(-70))}))}")


def ctx_for(b, theme='dark', geo=GALPAO, grant=True, unavailable=False, w=390, h=844, reduce=False):
    c = b.new_context(viewport={'width': w, 'height': h}, reduced_motion='reduce' if reduce else 'no-preference',
                      permissions=['geolocation'] if grant else [], geolocation=geo)
    c.add_init_script(INIT % (theme, 'true' if unavailable else 'false'))
    c.route('**tiles.openfreemap.org/**', lambda r: r.fulfill(status=204, body=''))
    c.route('**photon.komoot.io/**', lambda r: r.fulfill(status=200, body='{"features":[]}', headers={'content-type': 'application/json'}))
    c.route('**overpass**', lambda r: r.fulfill(status=200, body='{"elements":[]}', headers={'content-type': 'application/json'}))
    return c


def consent(pg):
    """Termos (uma vez na vida da conta): se a folha aparecer, aceita. Devolve os toques gastos nela."""
    try:
        pg.get_by_text('Antes de participar').wait_for(timeout=2500)
    except Exception:
        return 0
    pg.wait_for_timeout(900)  # a folha termina de subir
    pg.get_by_text('Tenho 18 anos ou mais').click()
    pg.get_by_text(re.compile('Li e aceito')).click()
    pg.get_by_role('button', name='Aceitar e continuar').click()
    return 3


def pick(pg, group, label):
    pg.get_by_role('radiogroup', name=group).get_by_role('radio', name=label, exact=True).click()


def calls(pg):
    return pg.evaluate('() => ({ geo: window.__geoCalls, mock: window.__fomoMockCalls || {} })')


def flow_full(pg, tag, shots=True):
    """Do lugar escolhido no Tô aqui até o relato enviado. Devolve toques e contadores."""
    taps = 0
    pg.goto(BASE + '/aqui', wait_until='networkidle'); pg.wait_for_timeout(2500)
    if shots: pg.screenshot(path=f'{OUT}/{tag}-0-aqui.png')
    geo_after_aqui = calls(pg)['geo']
    pg.get_by_role('button', name='Galpão 33').first.click(); taps += 1
    pg.wait_for_url(re.compile(r'/checkin/'), timeout=8000); pg.wait_for_timeout(1500)
    if shots: pg.screenshot(path=f'{OUT}/{tag}-1-checkin.png')
    a_checkin = axe(pg)
    pg.get_by_role('button', name='Tô aqui').click(); taps += 1
    termos = consent(pg)
    pg.wait_for_url(re.compile(r'/report/'), timeout=8000); pg.wait_for_timeout(1500)
    pg.get_by_text('Você está no local').wait_for(timeout=8000)
    if shots: pg.screenshot(path=f'{OUT}/{tag}-2-comota.png')
    a_report = axe(pg)
    pg.get_by_role('radio', name='Lotado').click(); taps += 1
    pick(pg, 'Vibe', 'Bombando'); taps += 1
    pick(pg, 'Fila na entrada', 'Curta'); taps += 1
    if shots: pg.screenshot(path=f'{OUT}/{tag}-3-preenchido.png')
    pg.get_by_role('button', name='Contar').click(); taps += 1
    pg.get_by_text(re.compile('já mudou')).wait_for(timeout=8000); pg.wait_for_timeout(600)
    if shots: pg.screenshot(path=f'{OUT}/{tag}-4-enviado.png')
    a_done = axe(pg)
    c = calls(pg)
    return {'toques': taps, 'toquesTermosPrimeiraVez': termos, 'leiturasLocalizacao': c['geo'], 'leiturasDepoisDoToAqui': c['geo'] - geo_after_aqui,
            'checkIn': c['mock'].get('checkIn', 0), 'relatosAceitos': c['mock'].get('reportAccepted', 0),
            'axe': {'checkin': a_checkin, 'comoTa': a_report, 'enviado': a_done}}


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')

    # 1. fluxo completo, nos dois temas e em 1280
    for theme in ['dark', 'light']:
        c = ctx_for(b, theme); pg = c.new_page()
        res['casos'][f'1-fluxo-{theme}'] = flow_full(pg, f'390-{theme}')
        # 8. voltar e reabrir (navegação dentro do app): o 2º relato em 30 min é recusado, nada duplica
        reab = {}
        try:
            pg.get_by_role('button', name='Ver o rolê').click(); pg.wait_for_url(re.compile(r'/event/'), timeout=8000); pg.wait_for_timeout(1500)
            geo0 = calls(pg)['geo']
            pg.get_by_role('button', name='Tô aqui · informar').click(); pg.wait_for_url(re.compile(r'/report/'), timeout=8000)
            pg.get_by_text('Você está no local').wait_for(timeout=12000)
            reab['leiturasNovas'] = calls(pg)['geo'] - geo0
            pg.get_by_role('radio', name='Cheio').click(); pick(pg, 'Vibe', 'Bom'); pick(pg, 'Fila na entrada', 'Sem fila')
            pg.get_by_role('button', name='Contar').click(); consent(pg); pg.wait_for_timeout(1500)
            reab['mensagem'] = pg.get_by_text('Seu relato já está valendo').inner_text()
        except Exception as e:
            reab['erro'] = str(e)[:160]
        m = calls(pg)['mock']
        reab['relatosEnviados'] = m.get('report', 0); reab['relatosAceitos'] = m.get('reportAccepted', 0)
        pg.screenshot(path=f'{OUT}/390-{theme}-reabrir.png')
        res['casos'][f'8-reabrir-{theme}'] = reab
        c.close()
    c = ctx_for(b, 'dark', w=1280, h=800); pg = c.new_page()
    res['casos']['1-fluxo-1280'] = {k: v for k, v in flow_full(pg, '1280-dark').items() if k != 'axe'}
    c.close()

    # 8b. fechar o "Como tá?" sem contar: o check-in fica, nenhum relato é criado
    c = ctx_for(b); pg = c.new_page()
    pg.goto(BASE + '/checkin/e-1', wait_until='networkidle'); pg.wait_for_timeout(2000)
    pg.get_by_role('button', name='Tô aqui').click(); consent(pg); pg.wait_for_url(re.compile(r'/report/'), timeout=8000); pg.wait_for_timeout(1500)
    pg.get_by_role('button', name='Fechar').first.click(); pg.wait_for_timeout(1500)
    m = calls(pg)['mock']
    res['casos']['8b-fechar-sem-contar'] = {'url': pg.url.replace(BASE, ''), 'checkIn': m.get('checkIn', 0), 'relatosEnviados': m.get('report', 0)}
    c.close()

    # 13. tela aberta por muito tempo: o ponto lido há mais de 3 min é relido antes de enviar; longe → não envia
    c = ctx_for(b); c.clock.install(); pg = c.new_page()
    pg.goto(BASE + '/report/e-1', wait_until='networkidle'); pg.wait_for_timeout(2500)
    pg.get_by_text('Você está no local').wait_for(timeout=12000)
    pg.get_by_role('radio', name='Cheio').click(); pick(pg, 'Vibe', 'Bom'); pick(pg, 'Fila na entrada', 'Curta')
    geo0 = calls(pg)['geo']
    c.set_geolocation(LONGE); c.clock.fast_forward('04:00')
    pg.get_by_role('button', name='Contar').click(); consent(pg); pg.wait_for_timeout(3000)
    pg.screenshot(path=f'{OUT}/390-dark-ponto-velho.png')
    m = calls(pg)
    res['casos']['13-ponto-velho'] = {'leiturasNovas': m['geo'] - geo0, 'relatosEnviados': m['mock'].get('report', 0),
                                     'avisoLonge': pg.get_by_text(re.compile('Você está a ~')).count() > 0}
    c.close()

    # 2. localização negada
    c = ctx_for(b, grant=False); pg = c.new_page()
    pg.goto(BASE + '/report/e-1', wait_until='networkidle'); pg.wait_for_timeout(12000)
    pg.screenshot(path=f'{OUT}/390-dark-negada.png')
    res['casos']['2-negada'] = {'texto': pg.get_by_role('alert').first.inner_text()[:120], 'contarAtivo': pg.get_by_role('button', name='Contar').is_enabled()}
    c.close()

    # 3. localização indisponível (GPS falha)
    c = ctx_for(b, unavailable=True); pg = c.new_page()
    pg.goto(BASE + '/report/e-1', wait_until='networkidle'); pg.wait_for_timeout(3000)
    pg.screenshot(path=f'{OUT}/390-dark-indisponivel.png')
    res['casos']['3-indisponivel'] = {'texto': pg.get_by_role('alert').first.inner_text()[:120], 'contarAtivo': pg.get_by_role('button', name='Contar').is_enabled()}
    c.close()

    # 4. fora do raio
    c = ctx_for(b, geo=LONGE); pg = c.new_page()
    pg.goto(BASE + '/report/e-1', wait_until='networkidle'); pg.wait_for_timeout(3000)
    pg.screenshot(path=f'{OUT}/390-dark-longe.png')
    res['casos']['4-longe'] = {'texto': pg.get_by_role('alert').first.inner_text()[:120], 'contarAtivo': pg.get_by_role('button', name='Contar').is_enabled()}
    c.close()

    # 5. erro no check-in: fica na tela, nada é enviado, dá para tentar de novo
    c = ctx_for(b); pg = c.new_page()
    pg.goto(BASE + '/checkin/e-1', wait_until='networkidle'); pg.wait_for_timeout(2000)
    pg.evaluate("() => { window.__fomoMockFail = { checkIn: 'Sem conexão. Tente de novo.' } }")
    pg.get_by_role('button', name='Tô aqui').click(); consent(pg); pg.wait_for_timeout(1500)
    r5 = {'url': pg.url.replace(BASE, ''), 'checkIn': calls(pg)['mock'].get('checkIn', 0)}
    pg.screenshot(path=f'{OUT}/390-dark-erro-checkin.png')
    pg.get_by_role('button', name='Tô aqui').click(); pg.wait_for_url(re.compile(r'/report/'), timeout=8000)
    r5['depoisDeTentarDeNovo'] = pg.url.replace(BASE, '')
    res['casos']['5-erro-checkin'] = r5

    # 6. erro no relato: escolhas ficam, nada duplicado, tentar de novo funciona
    pg.wait_for_timeout(1500)
    pg.get_by_role('radio', name='Cheio').click(); pick(pg, 'Vibe', 'Bom'); pick(pg, 'Fila na entrada', 'Curta')
    pg.evaluate("() => { window.__fomoMockFail = { report: 'Sem conexão. Tente de novo.' } }")
    pg.get_by_role('button', name='Contar').click(); consent(pg); pg.wait_for_timeout(1500)
    r6 = {'alerta': pg.get_by_role('alert').last.inner_text()[:80], 'lotacaoContinuaMarcada': pg.get_by_role('radio', name='Cheio').get_attribute('aria-checked'),
          'relatosAceitos': calls(pg)['mock'].get('reportAccepted', 0)}
    pg.screenshot(path=f'{OUT}/390-dark-erro-relato.png')
    pg.get_by_role('button', name='Contar').click(); pg.get_by_text(re.compile('já mudou')).wait_for(timeout=8000)
    r6['depoisDeTentarDeNovo'] = calls(pg)['mock'].get('reportAccepted', 0)
    res['casos']['6-erro-relato'] = r6
    c.close()

    # 7. toques repetidos: duplo toque em "Tô aqui" e em "Contar"
    c = ctx_for(b); pg = c.new_page()
    pg.goto(BASE + '/checkin/e-1', wait_until='networkidle'); pg.wait_for_timeout(2000)
    pg.get_by_role('button', name='Tô aqui').dblclick(); consent(pg)
    pg.wait_for_url(re.compile(r'/report/'), timeout=8000); pg.wait_for_timeout(1500)
    pg.get_by_role('radio', name='Lotado').click(); pick(pg, 'Vibe', 'Bom'); pick(pg, 'Fila na entrada', 'Curta')
    btn = pg.get_by_role('button', name='Contar')
    btn.dblclick(); btn.click(force=True, timeout=2000) if btn.is_visible() else None
    pg.get_by_text(re.compile('já mudou')).wait_for(timeout=8000)
    m = calls(pg)['mock']
    res['casos']['7-toques-repetidos'] = {'checkIn': m.get('checkIn', 0), 'relatosEnviados': m.get('report', 0), 'relatosAceitos': m.get('reportAccepted', 0)}
    c.close()

    # 9. sessão expirada no relato: mensagem + "Entrar"
    c = ctx_for(b); pg = c.new_page()
    pg.goto(BASE + '/report/e-1', wait_until='networkidle'); pg.wait_for_timeout(2500)
    pg.get_by_role('radio', name='Vazio').click(); pick(pg, 'Vibe', 'Ok'); pick(pg, 'Fila na entrada', 'Sem fila')
    pg.evaluate("() => { window.__fomoMockFail = { report: 'Entre na sua conta para continuar.' } }")
    pg.get_by_role('button', name='Contar').click(); consent(pg); pg.wait_for_timeout(1500)
    res['casos']['9-sessao'] = {'temBotaoEntrar': pg.get_by_role('button', name='Entrar').is_visible(), 'relatosAceitos': calls(pg)['mock'].get('reportAccepted', 0)}
    pg.screenshot(path=f'{OUT}/390-dark-sessao.png')
    c.close()

    # 11. movimento reduzido: toque sem escala
    c = ctx_for(b, reduce=True); pg = c.new_page()
    pg.goto(BASE + '/report/e-1', wait_until='networkidle'); pg.wait_for_timeout(2500)
    el = pg.get_by_role('radio', name='Cheio'); box = el.bounding_box()
    pg.mouse.move(box['x'] + 20, box['y'] + 20); pg.mouse.down(); pg.wait_for_timeout(300)
    res['casos']['11-reduzido'] = el.evaluate('e => ({ transform: getComputedStyle(e).transform, opacity: getComputedStyle(e).opacity })')
    pg.mouse.up(); c.close()

    # 12. teclado: Tab chega na lotação, Espaço marca, foco visível
    c = ctx_for(b); pg = c.new_page()
    pg.goto(BASE + '/report/e-1', wait_until='networkidle'); pg.wait_for_timeout(2500)
    found = None
    for i in range(12):
        pg.keyboard.press('Tab')
        lab = pg.evaluate("() => document.activeElement && (document.activeElement.getAttribute('aria-label') || '')")
        if lab == 'Vazio':
            found = i + 1; break
    r12 = {'tabsAteLotacao': found}
    if found:
        pg.keyboard.press('Space'); pg.wait_for_timeout(200)
        r12['marcouComEspaco'] = pg.get_by_role('radio', name='Vazio').get_attribute('aria-checked')
        r12['contorno'] = pg.evaluate("() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle + ' ' + s.outlineWidth }")
        pg.screenshot(path=f'{OUT}/390-dark-teclado.png')
    res['casos']['12-teclado'] = r12
    c.close()
    b.close()

json.dump(res, open(f'{OUT}/resultado.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
