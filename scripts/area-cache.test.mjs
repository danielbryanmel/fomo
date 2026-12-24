// node --experimental-strip-types --test scripts/area-cache.test.mjs
// R1.1 · Reaproveitar a consulta da área do mapa: só quando é seguro.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIMIT, REUSE_MS, canReuse, contains, originKey } from '../src/features/explore/areaCache.ts';

const big = { north: -23.50, south: -23.60, east: -46.60, west: -46.70 };
const inside = { north: -23.52, south: -23.58, east: -46.62, west: -46.68 };
const outside = { north: -23.49, south: -23.58, east: -46.62, west: -46.68 };
const q = { chip: null, query: '', originKey: '-' };
const prev = (over = {}) => ({ bounds: big, ...q, at: 1_000_000, count: 40, ...over });

test('tela dentro da área consultada, mesmos filtros, recente → reaproveita', () => {
  assert.equal(contains(big, inside), true);
  assert.equal(canReuse(prev(), inside, q, 1_000_000 + 10_000), true);
});

test('saiu da área, mudou filtro, busca ou origem → consulta de novo', () => {
  assert.equal(canReuse(prev(), outside, q, 1_000_000 + 1), false);
  assert.equal(canReuse(prev(), inside, { ...q, chip: 'bares' }, 1_000_001), false);
  assert.equal(canReuse(prev(), inside, { ...q, query: 'samba' }, 1_000_001), false);
  assert.equal(canReuse(prev(), inside, { ...q, originKey: '-23.55,-46.65' }, 1_000_001), false);
});

test('resposta velha (o "agora" muda) ou relógio voltando → consulta de novo', () => {
  assert.equal(canReuse(prev(), inside, q, 1_000_000 + REUSE_MS + 1), false);
  assert.equal(canReuse(prev(), inside, q, 999_000), false);
});

test('resposta que bateu no limite do servidor pode estar cortada → consulta de novo', () => {
  assert.equal(canReuse(prev({ count: LIMIT }), inside, q, 1_000_001), false);
  assert.equal(canReuse(prev({ count: LIMIT - 1 }), inside, q, 1_000_001), true);
});

test('sem consulta anterior → consulta', () => {
  assert.equal(canReuse(null, inside, q), false);
});

test('origem arredondada: alguns metros não mudam a chave; ~1 km muda', () => {
  assert.equal(originKey({ latitude: -23.5612, longitude: -46.6831 }), originKey({ latitude: -23.5638, longitude: -46.6849 }));
  assert.notEqual(originKey({ latitude: -23.561, longitude: -46.685 }), originKey({ latitude: -23.575, longitude: -46.685 }));
  assert.equal(originKey(null), '-');
});
