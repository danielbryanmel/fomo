// node --experimental-strip-types --test scripts/contrast.test.mjs
// Contraste (WCAG 2.x) de todo par texto/fundo e de todo marcador do mapa, nos dois temas.
// Texto normal >= 4,5:1; texto grande, ícone e marcador >= 3:1. Exceções ficam listadas com o motivo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { darkColors, heatDark, heatLight, lightColors } from '../src/theme/palette.ts';

import { ratio } from './contrast-lib.mjs';

const THEMES = { escuro: [darkColors, heatDark], claro: [lightColors, heatLight] };
const TEXT = ['text', 'textSecondary', 'textMuted', 'magentaInk', 'violetInk', 'chipText', 'liveInk'];
const SURF = ['background', 'surface', 'surfaceRaised', 'surfaceSheet'];

// Exceções conscientes (aparecem sempre com texto ao lado, então a cor não é a única pista).
const EXCECOES = new Set([
  'claro:liveInk/surfaceRaised', // verde-oliva no cinza do cartão elevado: usado só em ícone com rótulo
]);

for (const [nome, [c, h]] of Object.entries(THEMES)) {
  test(`${nome}: texto sobre superfícies >= 4,5:1`, () => {
    const falhas = [];
    for (const t of TEXT) for (const s of SURF) {
      const key = `${nome}:${t}/${s}`;
      const r = ratio(c[t], c[s]);
      if (r < 4.5 && !EXCECOES.has(key)) falhas.push(`${key} ${r.toFixed(2)}`);
    }
    assert.deepEqual(falhas, []);
  });

  test(`${nome}: texto sobre cor de destaque >= 4,5:1`, () => {
    assert.ok(ratio(c.textOnAccent, c.accent) >= 4.5, 'preto no magenta');
    assert.ok(ratio(c.textOnLive, c.live) >= 4.5, 'preto no lima');
    assert.ok(ratio(c.onSelected, c.selected) >= 4.5, 'selecionado');
    for (const l of [2, 3, 4]) assert.ok(ratio(h[l].fg, h[l].bg) >= 4.5, `etiqueta de lotação ${l}`);
  });

  test(`${nome}: tinta da lotação sobre fundo e folha >= 4,5:1`, () => {
    const falhas = [];
    for (const l of [1, 2, 3, 4]) for (const s of ['background', 'surfaceSheet']) {
      const r = ratio(h[l].ink, c[s]);
      if (r < 4.5) falhas.push(`${h[l].label}/${s} ${r.toFixed(2)}`);
    }
    assert.deepEqual(falhas, []);
  });

  test(`${nome}: marcadores do mapa >= 3:1 contra o fundo`, () => {
    for (const k of ['base', 'known']) assert.ok(ratio(c.pin[k], c.background) >= 3, `pin ${k} ${ratio(c.pin[k], c.background).toFixed(2)}`);
    for (const l of [2, 3, 4]) assert.ok(ratio(h[l].dot, c.background) >= 3, `ponto ${h[l].label}`);
  });

  test(`${nome}: base e conhecido se distinguem por luminância, não só por cor`, () => {
    assert.ok(ratio(c.pin.base, c.pin.known) >= 1.5);
  });
}
