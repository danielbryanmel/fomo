// node --test scripts/a11y-alvos.test.mjs
// Alvos de toque de 44 px corrigidos na causa (componente compartilhado), e interruptores sempre como linha inteira.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('campo de texto, chip e linhas tocáveis têm 44 px de verdade (não só hitSlop)', () => {
  assert.match(read('src/components/form/Field.tsx'), /input: \{[^}]*minHeight: 48/);
  assert.match(read('src/components/ui/Chip.tsx'), /hit: \{ minHeight: minTouch, minWidth: minTouch/);
  assert.match(read('src/components/post/PostCard.tsx'), /author: \{[^}]*minHeight: 44/);
  assert.match(read('src/components/feed/NightRanking.tsx'), /hall: \{[^}]*minHeight: 44/);
  assert.match(read('src/app/people.tsx'), /input: \{[^}]*minHeight: 44/);
  assert.match(read('src/app/settings.tsx'), /pill: \{[^}]*minHeight: 44/);
  assert.match(read('src/app/memories.tsx'), /headerBtn: \{[^}]*minHeight: 44/);
});

test('nenhum <Switch> solto: interruptor é a linha inteira (ToggleRow, role=switch, 44 px+)', () => {
  for (const f of ['src/app/preferencias.tsx', 'src/app/compose.tsx']) {
    const s = read(f);
    assert.doesNotMatch(s, /<Switch\b/, f);
    assert.match(s, /<ToggleRow/, f);
  }
  const t = read('src/components/form/ToggleRow.tsx');
  assert.match(t, /accessibilityState=\{\{ checked: value, disabled: !!disabled \}\}/);
  assert.match(t, /if \(!disabled\) onChange\(!value\)/);
});

test('a catraca da varredura existe e entra no CI', () => {
  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /varredura-limites\.py/);
  assert.match(ci, /360,390,768 dark,light/);
});

test('pins do mapa: nome real no elemento clicável, nunca "Map marker"; "Você está aqui" é imagem', () => {
  const m = read('src/components/map/ExploreMap.web.tsx');
  const code = m.replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /inner\.setAttribute\('role', 'button'\)/, 'botão dentro de botão');
  assert.match(m, /markerButton\(el, `\$\{e\.title\}/);
  assert.match(m, /markerButton\(el, liveA11y\(it\.v\.name, view\)\)/);
  assert.match(m, /cur\.m\.getElement\(\)\.setAttribute\('aria-label', liveA11y/);
  assert.match(m, /el\.setAttribute\('role', 'img'\)/);
});

test('rótulo do pin ao vivo tem espaço real entre nome, estado e idade (texto lido = nome falado)', () => {
  const m = read('src/components/map/ExploreMap.web.tsx');
  assert.match(m, /` <b style="color:\$\{heat \? heat\.ink : colors\.text\}">\$\{esc\(liveTitle\(view\)\)\}<\/b> <i>/);
  assert.match(m, /\.fomo-live \.fomo-pin-label \{ display: flex; gap: 5px;/, 'flex com gap: o espaço não muda o visual');
});
