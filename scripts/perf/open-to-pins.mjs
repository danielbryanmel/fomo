// Tempo real "abrir o app → pins visíveis" no build Web (Chrome com limite de rede e CPU, 390×844).
// "Visível" = há pin de lugar no DOM E nenhuma abertura do logo cobrindo a tela.
// Uso: node scripts/perf/open-to-pins.mjs <url> [repetições]   (ex.: http://localhost:8766/ 7)
// Requer o build de demonstração (sem Supabase): a latência da consulta é simulada por __fomoPerf.netMs.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';

const url = process.argv[2] ?? 'http://localhost:8766/';
const N = Number(process.argv[3] ?? 7);
const NET = {
  tipico: { name: '4G típico (9 Mbps, RTT 60 ms)', down: 9e6 / 8, up: 1.5e6 / 8, rtt: 60, apiMs: 360 },
  ruim: { name: '4G ruim (1,6 Mbps, RTT 150 ms)', down: 1.6e6 / 8, up: 0.75e6 / 8, rtt: 150, apiMs: 810 },
};
// apiMs: DNS+TCP+TLS para o Supabase (3 RTT) + preflight CORS (1 RTT) + POST (1 RTT) + 61 ms de servidor (150 lugares, PG17)

const watch = () => {
  window.__t = {};
  const tick = () => {
    const pin = document.querySelector('.fomo-live');
    const intro = document.querySelector('[aria-label="Pular abertura"]');
    if (pin && !window.__t.dom) window.__t.dom = performance.now();
    if (intro && !window.__t.intro) window.__t.intro = performance.now();
    if (pin && !intro && !window.__t.visible) { window.__t.visible = performance.now(); window.__t.pins = document.querySelectorAll('.fomo-live').length; }
    if (!window.__t.visible) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

const scenarios = [
  { id: 'primeira', label: 'Primeira abertura (sem cache, abertura do logo)', net: 'tipico', cpu: 4, intro: true, warm: false },
  { id: 'seguinte-quente', label: 'Aberturas seguintes, cache quente', net: 'tipico', cpu: 4, intro: false, warm: true },
  { id: 'seguinte-quente-1x', label: 'Aberturas seguintes, cache quente, CPU rápida', net: 'tipico', cpu: 1, intro: false, warm: true },
  { id: 'seguinte-fria', label: 'Aberturas seguintes, cache vazio (pós-atualização)', net: 'tipico', cpu: 4, intro: false, warm: false },
  { id: 'ruim-quente', label: '4G ruim, cache quente', net: 'ruim', cpu: 4, intro: false, warm: true },
  { id: 'denso', label: 'Área densa (150 lugares), cache quente', net: 'tipico', cpu: 4, intro: false, warm: true, venues: 150 },
  { id: 'retorno', label: 'Retorno ao app (voltar para a aba)', net: 'tipico', cpu: 4, intro: false, warm: true, back: true },
];

const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const out = [];
for (const sc of scenarios) {
  const net = NET[sc.net];
  const samples = [];
  for (let i = 0; i < N; i++) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
    await ctx.addInitScript(({ apiMs, venues, intro }) => {
      try {
        localStorage.setItem('fomo.onboarding.v1', 'done');
        if (!intro) localStorage.setItem('fomo.intro.v1', '1');
      } catch {}
      globalThis.__fomoPerf = { netMs: apiMs, venues };
    }, { apiMs: net.apiMs, venues: sc.venues, intro: sc.intro });
    await ctx.addInitScript(watch);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: net.rtt, downloadThroughput: net.down, uploadThroughput: net.up });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: sc.cpu });
    if (sc.warm) { // aquece o cache HTTP (como quem já abriu o app antes)
      await page.goto(url, { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__t?.visible, null, { timeout: 90000 });
    }
    if (sc.back) {
      await page.goto('about:blank');
      const t0 = Date.now();
      await page.goBack({ waitUntil: 'commit' });
      await page.waitForFunction(() => document.querySelector('.fomo-live'), null, { timeout: 90000 });
      samples.push({ visible: Date.now() - t0, dom: null, pins: await page.evaluate(() => document.querySelectorAll('.fomo-live').length) });
    } else {
      await page.goto(url, { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__t?.visible, null, { timeout: 90000 });
      const t = await page.evaluate(() => window.__t);
      samples.push({ visible: Math.round(t.visible), dom: Math.round(t.dom), pins: t.pins });
    }
    await ctx.close();
  }
  const vis = samples.map((s) => s.visible), dom = samples.map((s) => s.dom).filter((x) => x != null);
  const row = { cenario: sc.label, rede: net.name, cpu: `${sc.cpu}x`, n: N, pins: samples[0].pins,
    mediana_ms: q(vis, 0.5), p90_ms: q(vis, 0.9), pins_no_dom_mediana_ms: dom.length ? q(dom, 0.5) : null, amostras: vis };
  out.push(row);
  console.error(JSON.stringify(row));
}
await b.close();
console.log(JSON.stringify(out, null, 1));
