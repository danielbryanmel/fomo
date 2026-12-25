import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildBase, displayName } from './base-cidade.mjs';
import { runPipeline } from './pipeline.mjs';

const curated = JSON.parse(readFileSync(new URL('./curados-fomo-dev.json', import.meta.url), 'utf8'));
const src = [{ dataset: 'meta', record_id: 'r', property: '', license: 'CDLA-Permissive-2.0' }];
const row = (id, nome, cat, lat, extra = {}) => ({ id, nome, cat, confidence: 0.9, lat, lon: -46.70, release: '2026-12-16.0',
  enderecos: [{ freeform: 'Rua X, 1' }], sites: [], telefones: ['1'], redes: [], fontes: src, ...extra });
const rows = [
  row('base-bar-000001', 'Bar Comum', 'bar', -23.60),
  row('base-mus-000001', 'Casa Qualquer', 'music_venue', -23.61),
  row('base-sty-000001', '𝗔𝗣𝗣𝗢𝗟𝗢   𝟭𝟭', 'bar', -23.62),
  row('base-rej-000001', 'Bar Rejeitado', 'bar', -23.63),
  row('base-ltd-000001', 'Bar Exemplo Ltda ME', 'bar', -23.64),
  row('base-twn-000001', curated[0].name, 'bar', curated[0].latitude, { lon: curated[0].longitude }),
];
const res = runPipeline(rows, curated, { release: '2026-12-16.0', scope: 'teste-base' });

test('base: só candidatos; duplicata de curado e "para revisão" ficam fora', () => {
  const { json } = buildBase(res, { decisoes: {} }, { release: '2026-12-16.0' });
  const ids = json.lugares.map((l) => l[0]);
  assert.ok(!ids.includes('base-twn-000001'), 'duplicata de curado não entra');
  assert.ok(!ids.includes('base-ltd-000001'), 'razão social vai para revisão, não para o mapa');
  assert.ok(ids.includes('base-bar-000001'));
  assert.equal(json.fonte.atribuicao, '© Overture Maps Foundation');
  assert.ok(json.lugares.every((l) => l.length === 5), 'só id, nome, tipo, lon, lat');
});

test('base: música ao vivo da fonte vira "lugar" até a revisão confirmar', () => {
  const a = buildBase(res, { decisoes: {} }, { release: '2026-12-16.0' });
  assert.equal(a.json.lugares.find((l) => l[0] === 'base-mus-000001')[2], 'lugar');
  const b = buildBase(res, { decisoes: { 'base-mus-000001': { decisao: 'approved', tipo: 'musica_ao_vivo' } } }, { release: '2026-12-16.0' });
  assert.equal(b.json.lugares.find((l) => l[0] === 'base-mus-000001')[2], 'musica_ao_vivo');
});

test('base: revisão rejeita e aprova (inclusive quem estava "para revisão")', () => {
  const { json, conta } = buildBase(res, { versao: 't', decisoes: { 'base-rej-000001': { decisao: 'rejected' }, 'base-ltd-000001': { decisao: 'approved', tipo: 'bar' } } }, { release: '2026-12-16.0' });
  const ids = json.lugares.map((l) => l[0]);
  assert.ok(!ids.includes('base-rej-000001') && ids.includes('base-ltd-000001'));
  assert.equal(conta.rejeitados_na_revisao, 1);
  assert.equal(conta.aprovados_na_revisao, 1);
});

test('base: nome exibido sem letras estilizadas e determinístico', () => {
  assert.equal(displayName('𝗔𝗣𝗣𝗢𝗟𝗢   𝟭𝟭'), 'APPOLO 11');
  assert.equal(displayName('Ｉｃｅｌｕｃｙ'), 'Icelucy');
  const a = JSON.stringify(buildBase(res, { decisoes: {} }, { release: 'x' }).json);
  const b = JSON.stringify(buildBase(runPipeline([...rows].reverse(), curated, { release: '2026-12-16.0', scope: 'teste-base' }), { decisoes: {} }, { release: 'x' }).json);
  assert.equal(a, b);
});

test('revisão → SQL idempotente, sem nomes, nunca em duplicata', async () => {
  const { reviewSql } = await import('./base-cidade.mjs');
  const sql = reviewSql({ versao: 'centro-1', decisoes: { 'base-rej-000001': { decisao: 'rejected', motivo: 'não é bar' }, 'base-mus-000001': { decisao: 'approved', tipo: 'musica_ao_vivo' } } });
  assert.ok(!sql.includes('Bar Rejeitado') && !sql.includes('Casa Qualquer'));
  assert.match(sql, /status in \('candidate', 'needs_review', 'approved', 'rejected'\)/);
  assert.throws(() => reviewSql({ decisoes: { x: { decisao: 'promoted' } } }));
  assert.throws(() => reviewSql({ decisoes: { x: { decisao: 'approved', tipo: 'restaurante' } } }));
});
