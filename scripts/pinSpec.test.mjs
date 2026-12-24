// node --experimental-strip-types --test scripts/pinSpec.test.mjs — os 3 níveis de lugar no mapa (D0b).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pinA11yLabel, pinSpec, pinTier } from '../src/features/map/pinSpec.ts';

const base = { origin: 'imported', confirmed: false, freshness: 'none', crowd: null };

test('importado sem confirmação é ponto de base, discreto e agrupável', () => {
  const s = pinSpec(base);
  assert.equal(s.tier, 'base');
  assert.equal(s.glyph, false);
  assert.ok(s.size < 10);
  assert.equal(s.labelMinZoom, 16);
  assert.equal(s.clusterable, true);
});

test('importado confirmado e curado sem relato são "conhecidos"', () => {
  assert.equal(pinTier({ ...base, confirmed: true }), 'known');
  assert.equal(pinTier({ origin: 'curated', freshness: 'none', crowd: null }), 'known');
  assert.equal(pinTier({ origin: 'community', freshness: 'none', crowd: null }), 'known');
});

test('ao vivo nunca entra em grupo, venha de onde vier', () => {
  for (const origin of ['curated', 'community', 'imported']) for (const freshness of ['fresh', 'aging']) for (const crowd of [1, 2, 3, 4]) {
    const s = pinSpec({ origin, confirmed: false, freshness, crowd });
    assert.equal(s.tier, 'live');
    assert.equal(s.clusterable, false);
    assert.equal(s.labelMinZoom, 0);
  }
});

test('hierarquia: ao vivo > conhecido > base (tamanho e ordem de desenho)', () => {
  const live = pinSpec({ origin: 'curated', freshness: 'aging', crowd: 1 });
  const known = pinSpec({ origin: 'curated', freshness: 'none', crowd: null });
  const b = pinSpec(base);
  assert.ok(live.size > known.size && known.size > b.size);
  assert.ok(live.z > known.z && known.z > b.z);
});

test('envelhecendo: 60% com aro, sem pulso', () => {
  const s = pinSpec({ origin: 'curated', freshness: 'aging', crowd: 4 });
  assert.equal(s.opacity, 0.6);
  assert.equal(s.ring, true);
  assert.equal(s.pulse, false);
});

test('pulso só no Lotado fresco e nunca com reduzir movimento', () => {
  assert.equal(pinSpec({ origin: 'curated', freshness: 'fresh', crowd: 4 }).pulse, true);
  assert.equal(pinSpec({ origin: 'curated', freshness: 'fresh', crowd: 3 }).pulse, false);
  assert.equal(pinSpec({ origin: 'curated', freshness: 'fresh', crowd: 4 }, { reduceMotion: true }).pulse, false);
});

test('rótulo acessível não depende de cor', () => {
  assert.equal(pinA11yLabel('Caixote', pinSpec({ origin: 'curated', freshness: 'fresh', crowd: 3 }), 'Cheio', 'há 5 min'), 'Caixote, Cheio, há 5 min');
  assert.match(pinA11yLabel('Bar X', pinSpec(base)), /ainda não confirmado/);
  assert.match(pinA11yLabel('Bar Y', pinSpec({ origin: 'curated', freshness: 'none', crowd: null })), /sem relato agora/);
});
