// node --experimental-strip-types --test scripts/categories.test.mjs — E2: família de ícones e categorias.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GLYPH_KINDS, GLYPH_MARKUP, glyphSvg } from '../src/features/categories/glyphs.ts';
import { CATEGORIES, CATEGORY, OVERTURE_TO_FOMO, categoryText } from '../src/features/categories/catalog.ts';
import { darkColors, heatDark, heatLight, lightColors } from '../src/theme/palette.ts';
import { ratio } from './contrast-lib.mjs';

test('toda categoria tem ícone desenhado, e as pedidas para a Noite Viva existem', () => {
  for (const c of CATEGORIES) assert.ok(GLYPH_MARKUP[c.glyph], c.id);
  for (const id of ['bar', 'balada', 'rooftop', 'samba', 'musica_ao_vivo', 'casa_de_show', 'restaurante']) assert.ok(CATEGORY[id], id);
});

test('família consistente: só path/circle/ellipse/rect, sem cor nem preenchimento próprio, dentro da grade 24', () => {
  for (const k of GLYPH_KINDS) {
    const m = GLYPH_MARKUP[k];
    assert.match(m, /^(<(path|circle|ellipse|rect)\s[^>]*\/>)+$/, k);
    assert.doesNotMatch(m, /fill=|stroke=|style=|#[0-9a-f]{3,6}/i, `${k}: cor fixa no ícone`);
    // números de coordenada absoluta (cx, cy, x, y) dentro de 1..23
    for (const [, n] of m.matchAll(/\b(?:cx|cy|x|y)="([\d.]+)"/g)) assert.ok(Number(n) >= 1 && Number(n) <= 23, `${k}: ${n}`);
  }
});

test('SVG gerado usa a cor e a espessura pedidas e é decorativo para leitor de tela', () => {
  const s = glyphSvg('bar', '#123456', 20, 2.2);
  assert.match(s, /stroke="#123456"/);
  assert.match(s, /stroke-width="2.2"/);
  assert.match(s, /aria-hidden="true"/);
});

test('ícone no pin ao vivo tem contraste >= 3:1 com o disco, nos 4 níveis e nos 2 temas', () => {
  for (const [name, heat] of [['escuro', heatDark], ['claro', heatLight]]) {
    for (const lvl of [1, 2, 3, 4]) {
      const r = ratio(heat[lvl].fg, heat[lvl].dot);
      assert.ok(r >= 3, `${name} nível ${lvl}: ${r.toFixed(2)}:1 (${heat[lvl].fg} sobre ${heat[lvl].dot})`);
    }
  }
});

test('ícone no pin conhecido tem contraste >= 3:1 com o disco nos 2 temas', () => {
  for (const c of [darkColors, lightColors]) assert.ok(ratio(c.pin.known, c.pin.knownFill) >= 3, `${c.pin.known} sobre ${c.pin.knownFill}`);
});

test('categoria importada nunca se passa por confirmada', () => {
  for (const c of CATEGORIES) {
    assert.match(categoryText(c.id, 'imported'), / · segundo a base$/);
    assert.doesNotMatch(categoryText(c.id, 'confirmed'), /segundo a base/);
  }
  // music_venue da fonte não vira "Música ao vivo"
  assert.equal(OVERTURE_TO_FOMO.music_venue, 'musica_ao_vivo');
  assert.equal(categoryText('musica_ao_vivo', 'imported'), 'Casa com palco · segundo a base');
  assert.equal(categoryText('musica_ao_vivo', 'confirmed'), 'Música ao vivo');
});

test('todas as categorias de noite do piloto têm destino no catálogo', () => {
  const piloto = ['bar', 'brewery', 'lounge', 'alcoholic_beverage_venue', 'pub', 'cocktail_bar', 'wine_bar', 'beer_bar', 'sports_bar',
    'dance_club', 'nightlife_venue', 'night_club', 'karaoke', 'music_venue', 'jazz_and_blues', 'performing_arts_venue', 'comedy_club'];
  for (const c of piloto) assert.ok(CATEGORY[OVERTURE_TO_FOMO[c]], c);
});
