// node --test scripts/r1-1-mapa.test.mjs
// R1.1 · Refino do mapa: regras que o código tem de manter.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const screen = code(read('src/app/(tabs)/index.tsx'));
const chips = code(read('src/features/explore/MapFilterChips.tsx'));
const top = code(read('src/features/explore/MapTopBar.tsx'));
const map = read('src/components/map/ExploreMap.web.tsx');
const row = code(read('src/components/live/LiveVenueRow.tsx'));
const card = code(read('src/features/explore/LiveNowCard.tsx'));
const tabs = code(read('src/components/navigation/FloatingTabBar.tsx'));
const hook = code(read('src/features/explore/useLiveVenues.ts'));

test('contagem ao vivo aparece num lugar só: o topo. O chip "Agora" não repete número', () => {
  assert.match(chips, /label="Agora"/);
  assert.doesNotMatch(chips + screen, /`Agora · \$\{/);
  assert.match(top, /ao vivo · \$\{clock\}/);
});

test('folha recolhida se adapta: mais alta só quando há carrossel ao vivo', () => {
  assert.match(screen, /const collapsed = live\.liveCount > 0 \|\| \(live\.loading && !live\.items\.length\) \? COLLAPSED_LIVE : COLLAPSED_QUIET/);
  assert.match(screen, /snapPoints=\{snaps\}/);
  const live = Number(read('src/app/(tabs)/index.tsx').match(/COLLAPSED_LIVE = (\d+)/)[1]);
  const quiet = Number(read('src/app/(tabs)/index.tsx').match(/COLLAPSED_QUIET = (\d+)/)[1]);
  assert.ok(quiet < live && quiet <= 230, `${quiet} < ${live}`); // 230 = 210 + 20 da alça de 44 px
});

test('tela do mapa ficou menor que 450 linhas (era 541) e as partes saíram para componentes', () => {
  const n = read('src/app/(tabs)/index.tsx').split('\n').length;
  assert.ok(n < 450, `${n} linhas`);
  for (const c of ['MapTopBar', 'MapSearchField', 'MapFilterChips', 'MapNowBlock']) assert.ok(screen.includes(`<${c}`), c);
});

test('de longe, lugar conhecido sem relato vira ponto de 10 px sem ícone; ao vivo não muda', () => {
  assert.match(map, /\.fomo-map:not\(\.z14\) \.fomo-live\.none:not\(\.sel\) \.d \{ width: 10px !important; height: 10px !important;/);
  assert.match(map, /\.fomo-map:not\(\.z14\) \.fomo-live\.none:not\(\.sel\) \.d svg \{ display: none; \}/);
  assert.doesNotMatch(map, /fomo-live\.(live|fresh|aging)[^{]*\{[^}]*width: 10px/);
});

test('agrupamentos da camada de base menores (máx. 13 px) e mais nítidos', () => {
  const m = map.match(/'circle-radius': \['step', \['get', 'point_count'\], ([\d, ]+)\]/);
  const vals = m[1].split(',').map(Number).filter((_, i) => i % 2 === 0);
  assert.ok(Math.max(...vals) <= 13, String(vals));
  assert.match(map, /'circle-opacity': 0\.26/);
});

test('cartão ao vivo mostra o nome em até 2 linhas; linha da lista tem 2 linhas e sem seta', () => {
  assert.match(card, /numberOfLines=\{2\}>\{v\.name\}/);
  assert.doesNotMatch(row, /ChevronRight/);
  assert.equal((row.match(/<Text variant="(bodyStrong|caption)"[^>]*numberOfLines=\{1\}/g) ?? []).length, 3); // nome + (estado OU meta)
  assert.match(row, /meta \|\| 'Sem relato agora'/);
});

test('barra de abas: tablist, rótulo do R0 (sem tamanho solto), "+" grafite e anel de foco', () => {
  assert.match(tabs, /accessibilityRole="tablist"/);
  assert.match(tabs, /accessibilityRole="tab"/);
  assert.doesNotMatch(tabs, /fontSize:\s*\d/);
  assert.match(tabs, /variant="small"/);
  assert.doesNotMatch(tabs, /backgroundColor: colors\.accent/);
  assert.match(tabs, /focusring/);
});

test('cartão do lugar sobe da base e reanima ao trocar de lugar', () => {
  assert.match(screen, /<Appear key=\{selectedVenue\.v\.id\} kind="up"/);
});

test('consulta da área usa o cache e força nova leitura no refresh, ao voltar ao app, após relato e no "tentar de novo"', () => {
  assert.match(hook, /canReuse\(last\.current/);
  assert.ok((hook.match(/load\(true\)/g) ?? []).length >= 3, 'load(true) em refresh/visibilidade/relato/retry');
});
