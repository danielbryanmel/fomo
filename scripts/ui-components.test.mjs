// node --test scripts/ui-components.test.mjs
// R0: os componentes migrados para a fundação visual não têm valores soltos e mantêm acessibilidade.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const MIGRATED = ['Text', 'Button', 'IconButton', 'Chip', 'Card'];
const src = Object.fromEntries(MIGRATED.map((n) => [n, readFileSync(new URL(`../src/components/ui/${n}.tsx`, import.meta.url), 'utf8')]));
// tira comentários para não acusar números citados em explicação
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

for (const [name, s] of Object.entries(src)) {
  const c = code(s);
  test(`${name}: nenhuma cor solta (hex, rgb, nome)`, () => {
    assert.deepEqual(c.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|'(white|black|red)'/g) ?? [], []);
  });
  test(`${name}: nenhum tamanho de letra literal`, () => {
    assert.deepEqual(c.match(/fontSize:\s*\d/g) ?? [], []);
  });
  test(`${name}: raio e altura vêm dos tokens`, () => {
    assert.deepEqual(c.match(/(borderRadius|minHeight|height|minWidth):\s*\d/g) ?? [], []);
  });
}

for (const name of ['Button', 'IconButton', 'Chip']) {
  test(`${name}: papel de botão, estado acessível e anel de foco do teclado`, () => {
    const s = src[name];
    assert.match(s, /accessibilityRole=("button"|\{role\})/);
    assert.match(s, /accessibilityState=/);
    assert.match(s, /focusring/);
  });
}

test('Button: altura vem de controlHeight (52 ou 44) e o carregando avisa leitor de tela (busy)', () => {
  assert.match(src.Button, /minHeight: controlHeight\[size\]/);
  assert.match(src.Button, /busy: !!loading/);
});

test('Chip: área de toque de 44 mesmo com a parte visível de 36', () => {
  assert.match(src.Chip, /hit: \{ minHeight: minTouch/);
  assert.match(src.Chip, /minHeight: controlHeight\.chip/);
});

test('Chip: em grupo de escolha única vira rádio com aria-checked', () => {
  assert.match(src.Chip, /role = 'button'/);
  assert.match(src.Chip, /'aria-checked': !!selected/);
});

test('IconButton: respeita movimento reduzido', () => {
  assert.match(src.IconButton, /useReducedMotion/);
  assert.match(src.IconButton, /reduce \? 1 :/);
});

test('Text: rosa como texto usa a tinta acessível, não o magenta chapado', () => {
  assert.match(src.Text, /accent: colors\.magentaInk/);
});
