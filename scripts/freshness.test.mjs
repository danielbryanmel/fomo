// node --experimental-strip-types --test scripts/freshness.test.mjs — regra de frescor do ao vivo (app aberto por horas).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ageLabel, ageMin, compareLive, freshnessOf, venueLiveView } from '../src/features/live/freshness.ts';

const L = { ttlMin: 90, freshMin: 30 };
const T0 = Date.parse('2026-12-18T01:00:00Z');
const at = (min) => new Date(T0 - min * 60_000).toISOString();
const venue = (over = {}) => ({ id: 'v', name: 'Bar', kind: 'bar', neighborhood: null, address: '', latitude: 0, longitude: 0, geoPrecision: 'numero',
  chips: [], distanceM: null, checkinsNow: null, live: { reportsCount: 3, minReports: 1, lastReportAt: at(5), crowd: 3, vibe: null, queue: null, music: null }, ...over });

test('recente, envelhecendo e vencido', () => {
  assert.equal(freshnessOf(at(5), T0, L), 'fresh');
  assert.equal(freshnessOf(at(30), T0, L), 'aging');
  assert.equal(freshnessOf(at(89), T0, L), 'aging');
  assert.equal(freshnessOf(at(90), T0, L), 'none');
  assert.equal(freshnessOf(null, T0, L), 'none');
});

test('app aberto por horas: relato válido na consulta vence depois e some como "agora"', () => {
  const v = venue({ live: { ...venue().live, lastReportAt: at(80) } });
  assert.equal(venueLiveView(v, T0, L).crowd, 3);
  const later = venueLiveView(v, T0 + 15 * 60_000, L);
  assert.equal(later.freshness, 'none');
  assert.equal(later.crowd, null);
  assert.equal(later.reports, 0);
});

test('relógio do aparelho errado é corrigido pelo servidor', () => {
  // aparelho 2 h atrasado: sem correção o relato de 100 min pareceria de agora
  const phone = T0 - 2 * 3600_000;
  assert.equal(freshnessOf(at(100), phone, L), 'fresh');
  assert.equal(freshnessOf(at(100), phone, L, 2 * 3600_000), 'none');
});

test('rótulos de idade', () => {
  assert.equal(ageLabel(ageMin(at(0), T0)), 'agora');
  assert.equal(ageLabel(12), 'há 12 min');
  assert.equal(ageLabel(65), 'há 1 h 05');
  assert.equal(ageLabel(120), 'há 2 h');
  assert.equal(ageLabel(null), '');
});

test('ordem: recente > envelhecendo > sem relato; depois distância', () => {
  const mk = (name, min, d) => { const v = venue({ name, distanceM: d, live: { ...venue().live, lastReportAt: min === null ? null : at(min) } }); return { v, view: venueLiveView(v, T0, L) }; };
  const list = [mk('sem', null, 10), mk('velho', 40, 50), mk('novo', 5, 900), mk('perto', null, 5)].sort(compareLive).map((x) => x.v.name);
  assert.deepEqual(list, ['novo', 'velho', 'perto', 'sem']);
});
