// node --experimental-strip-types --test scripts/baseLayer.test.mjs — E1: camada de base com milhares de pontos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_LAYER, meters, SHADOW_M, synthBase, toGeoJSON, visibleBase } from '../src/features/map/baseLayer.ts';
import { pinSpec } from '../src/features/map/pinSpec.ts';

test('a camada de base segue o pinSpec: ponto de 7 px e nome só a partir do zoom 16', () => {
  const b = pinSpec({ origin: 'imported', confirmed: false, freshness: 'none', crowd: null });
  assert.equal(BASE_LAYER.pointRadius * 2, b.size);
  assert.equal(BASE_LAYER.labelMinZoom, b.labelMinZoom);
});

test('ao vivo nunca é agrupável; só a base agrupa', () => {
  for (const crowd of [1, 2, 3, 4]) for (const freshness of ['fresh', 'aging']) {
    for (const origin of ['curated', 'community', 'imported']) {
      assert.equal(pinSpec({ origin, confirmed: false, freshness, crowd }).clusterable, false, `${origin} ${freshness} ${crowd}`);
    }
  }
});

test('ponto de base colado a um lugar ao vivo/conhecido sai da fonte agrupável (nenhum grupo em cima de relato)', () => {
  const live = { id: 'v1', lon: -46.684, lat: -23.566 };
  const base = [
    { id: 'a', name: 'colado', kind: 'bar', lon: live.lon + 0.0001, lat: live.lat },        // ~10 m
    { id: 'b', name: 'perto', kind: 'bar', lon: live.lon + 0.0003, lat: live.lat },         // ~30 m
    { id: 'c', name: 'longe', kind: 'bar', lon: live.lon + 0.001, lat: live.lat },          // ~100 m
  ];
  const out = visibleBase(base, [live]).map((p) => p.id);
  assert.deepEqual(out, ['c']);
  assert.ok(meters(base[1].lon, base[1].lat, live.lon, live.lat) < SHADOW_M);
});

test('vizinhos de célula da grade também contam (lugar ao vivo na borda da célula)', () => {
  const live = { id: 'v', lon: -46.69999, lat: -23.56 };
  const out = visibleBase([{ id: 'x', name: 'x', kind: 'bar', lon: -46.70002, lat: -23.56 }], [live]);
  assert.equal(out.length, 0);
});

test('9.000 pontos contra 300 lugares ao vivo/conhecidos: filtro rápido (< 150 ms) e resultado igual à força bruta', () => {
  const base = synthBase(9000, 3);
  const anchors = synthBase(300, 11).map((p) => ({ id: p.id, lon: p.lon, lat: p.lat }));
  const t = performance.now();
  const fast = visibleBase(base, anchors);
  const ms = performance.now() - t;
  const brute = base.filter((p) => !anchors.some((a) => meters(p.lon, p.lat, a.lon, a.lat) < SHADOW_M));
  assert.deepEqual(fast.map((p) => p.id), brute.map((p) => p.id));
  assert.ok(ms < 150, `${ms.toFixed(1)} ms`);
});

test('gerador do laboratório é determinístico, fica na Grande SP e marca os nomes como teste', () => {
  const a = synthBase(1000, 5), b = synthBase(1000, 5);
  assert.deepEqual(a, b);
  assert.ok(a.every((p) => p.lon > -46.9 && p.lon < -46.3 && p.lat > -23.9 && p.lat < -23.3));
  assert.ok(a.every((p) => p.name.startsWith('Lugar teste') && p.id.startsWith('lab-')));
});

test('GeoJSON leva só id, nome e categoria (sem contato, endereço ou fonte)', () => {
  const g = toGeoJSON(synthBase(3));
  assert.equal(g.features.length, 3);
  assert.deepEqual(Object.keys(g.features[0].properties).sort(), ['id', 'kind', 'name']);
});
