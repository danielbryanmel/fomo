// node --experimental-strip-types --test scripts/design-tokens.test.mjs
// R0: regras da fundação visual. Contraste WCAG 2.x nos dois temas, os sete tamanhos de letra,
// expandida só a partir de 22, raios por papel e alturas de controle >= 44.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { darkColors, heatDark, heatLight, lightColors } from '../src/theme/palette.ts';
import { controlHeight, EXPANDED_FROM, minTouch, radius, TYPE_SIZES, typeSpec } from '../src/theme/scale.ts';

const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const THEMES = { escuro: [darkColors, heatDark], claro: [lightColors, heatLight] };
// Camadas onde texto de leitura aparece. surfaceHigh (camada 3) é trilho/pressionado: só texto principal.
const READ_SURF = ['background', 'surface', 'surfaceRaised'];
const READ_TEXT = ['text', 'textSecondary', 'textMuted', 'magentaInk', 'violetInk', 'chipText', 'danger'];

for (const [nome, [c, h]] of Object.entries(THEMES)) {
  test(`${nome}: texto de leitura >= 4,5:1 nas camadas 0–2`, () => {
    const falhas = [];
    for (const t of READ_TEXT) for (const s of READ_SURF) {
      const r = ratio(c[t], c[s]);
      if (r < 4.5) falhas.push(`${t}/${s} ${r.toFixed(2)}`);
    }
    assert.deepEqual(falhas, []);
  });

  test(`${nome}: texto principal >= 4,5:1 também na camada 3`, () => {
    assert.ok(ratio(c.text, c.surfaceHigh) >= 4.5);
  });

  test(`${nome}: "agora" (liveInk) >= 4,5:1 no fundo e no cartão`, () => {
    for (const s of ['background', 'surface']) assert.ok(ratio(c.liveInk, c[s]) >= 4.5, `liveInk/${s} ${ratio(c.liveInk, c[s]).toFixed(2)}`);
  });

  test(`${nome}: rótulo de botão >= 4,5:1 em todos os estados`, () => {
    const pares = [
      ['textOnAccent', 'accent'], ['textOnAccent', 'accentPressed'],
      ['textOnLive', 'live'], ['textOnLive', 'livePressed'],
      ['onSelected', 'selected'], ['onSelected', 'selectedPressed'],
      ['text', 'surfaceRaised'], ['text', 'surfaceHigh'],
    ];
    const falhas = pares.filter(([f, b]) => ratio(c[f], c[b]) < 4.5).map(([f, b]) => `${f}/${b} ${ratio(c[f], c[b]).toFixed(2)}`);
    assert.deepEqual(falhas, []);
  });

  test(`${nome}: anel de foco >= 3:1 contra o fundo e as camadas`, () => {
    for (const s of ['background', 'surface', 'surfaceRaised']) assert.ok(ratio(c.focus, c[s]) >= 3, `focus/${s}`);
  });

  test(`${nome}: borda forte e ícones de marca >= 3:1 (componentes não textuais)`, () => {
    assert.ok(ratio(c.accent, c.background) >= 3, 'rosa no fundo');
    assert.ok(ratio(c.liveInk, c.background) >= 3, 'lima no fundo');
    assert.ok(ratio(c.violetInk, c.background) >= 3, 'violeta no fundo');
  });

  test(`${nome}: etiquetas de lotação >= 4,5:1`, () => {
    for (const l of [2, 3, 4]) assert.ok(ratio(h[l].fg, h[l].bg) >= 4.5, `etiqueta ${h[l].label} ${ratio(h[l].fg, h[l].bg).toFixed(2)}`);
    for (const l of [1, 2, 3, 4]) assert.ok(ratio(h[l].ink, c.background) >= 4.5, `tinta ${h[l].label}`);
  });
}

test('tema claro não é o escuro invertido: cartão é a camada mais clara', () => {
  assert.ok(lum(lightColors.surface) > lum(lightColors.background), 'cartão branco sobre o papel');
  assert.ok(lum(lightColors.surfaceRaised) < lum(lightColors.background), 'controle embutido, mais escuro que o papel');
  assert.ok(lum(darkColors.surface) > lum(darkColors.background), 'no escuro, cada camada sobe em luminância');
  assert.ok(lum(darkColors.surfaceRaised) > lum(darkColors.surface));
  assert.ok(lum(darkColors.surfaceHigh) > lum(darkColors.surfaceRaised));
});

test('as quatro camadas de grafite são as aprovadas', () => {
  assert.deepEqual(
    [darkColors.background, darkColors.surface, darkColors.surfaceRaised, darkColors.surfaceHigh],
    ['#0A0A0B', '#141317', '#1C1B20', '#2A2930'],
  );
});

test('sete tamanhos de letra, e só eles', () => {
  assert.deepEqual([...TYPE_SIZES].sort((a, b) => b - a), [44, 34, 22, 16, 15, 13, 12]);
  for (const [k, v] of Object.entries(typeSpec)) assert.ok(TYPE_SIZES.includes(v.size), `${k} usa ${v.size}`);
});

test('expandida só a partir de 22', () => {
  for (const [k, v] of Object.entries(typeSpec)) {
    if (v.weight === 'expanded') assert.ok(v.size >= EXPANDED_FROM, `${k} é expandida com ${v.size}`);
  }
});

test('altura de linha nunca menor que o tamanho', () => {
  for (const [k, v] of Object.entries(typeSpec)) assert.ok(v.line >= v.size, k);
});

test('raios por papel', () => {
  assert.deepEqual([radius.badge, radius.chip, radius.control, radius.button, radius.card, radius.sheet], [6, 12, 14, 16, 20, 24]);
});

test('controles com alvo de toque >= 44', () => {
  assert.equal(minTouch, 44);
  assert.ok(controlHeight.lg >= minTouch && controlHeight.md >= minTouch);
});

for (const [nome, [c]] of Object.entries(THEMES)) {
  test(`${nome}: marcadores do mapa >= 3:1 contra o fundo e base ≠ conhecido`, () => {
    for (const k of ['base', 'known']) assert.ok(ratio(c.pin[k], c.background) >= 3, `pin ${k} ${ratio(c.pin[k], c.background).toFixed(2)}`);
    assert.ok(ratio(c.pin.base, c.pin.known) >= 1.5, 'base e conhecido se distinguem por luminância');
  });
}
