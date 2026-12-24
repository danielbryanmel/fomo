// node --test scripts/places/pipeline.test.mjs
// B3 · pipeline: idempotência, deduplicação contra os 69 curados, licença e proveniência, região e etiquetas.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { batchIdOf, placeId, regionOf, reportMarkdown, runPipeline, stableUuid, suggestedTags, toIdempotentSql } from './pipeline.mjs';

const curated = JSON.parse(readFileSync(new URL('./curados-fomo-dev.json', import.meta.url), 'utf8'));
const REL = '2026-12-16.0';
const fonte = (lic = 'CDLA-Permissive-2.0', ds = 'meta') => [{ dataset: ds, record_id: 'r', property: '', license: lic }];
const ov = (id, nome, cat, lat, lon, x = {}) => ({ id, nome, cat, confidence: 0.9, lat, lon, release: REL,
  enderecos: [{ freeform: 'Rua X, 1', locality: 'São Paulo' }], sites: ['https://x.test'], telefones: [], redes: [], fontes: fonte(), ...x });
const off = (m) => m / 111_320; // metros → graus de latitude
const kindCat = { bar: 'bar', pub: 'pub', balada: 'dance_club', casa_de_show: 'performing_arts_venue', samba: 'bar', ponto: 'bar' };

test('IDs estáveis: mesmo id externo → mesmo UUID; lote estável por release e escopo', () => {
  assert.equal(placeId('overture', 'abc'), placeId('overture', 'abc'));
  assert.notEqual(placeId('overture', 'abc'), placeId('overture', 'abd'));
  assert.match(stableUuid('x'), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(batchIdOf('overture', REL, 'sp'), batchIdOf('overture', REL, 'sp'));
});

test('idempotência: duas execuções sobre a mesma entrada geram o MESMO SQL e o mesmo relatório', () => {
  const rows = [ov('id-1', 'Bar Alpha', 'bar', -23.561, -46.69), ov('id-2', 'Clube Beta', 'dance_club', -23.57, -46.68), ov('id-3', 'Bar Alpha', 'bar', -23.56101, -46.69001)];
  const a = runPipeline(rows, curated, { release: REL, scope: 'teste' });
  const b = runPipeline([...rows].reverse(), curated, { release: REL, scope: 'teste' });
  const sql = (r) => toIdempotentSql(r, { release: REL, scope: 'teste', filter: {}, venuesCount: curated.length });
  assert.equal(sql(a), sql(b));
  assert.deepEqual(a.report, b.report);
  assert.match(sql(a), /on conflict \(provider, external_id\) do update/);
  assert.match(sql(a), /on conflict \(provider, release, scope\) do update/);
  assert.match(sql(a), /on conflict \(base_place_id, dataset, property\) do update/);
  assert.match(sql(a), /status in \('approved','rejected','promoted'\) then private\.base_places\.status/);
});

test('deduplicação contra os 69 curados: o "mesmo lugar" do Overture (mesmo nome, até 30 m) é ligado ao curado', () => {
  assert.equal(curated.length, 69);
  const twins = curated.map((v, i) => ov(`twin-${i}`, v.name, kindCat[v.kind] ?? 'bar', v.latitude + off(25), v.longitude));
  const r = runPipeline(twins, curated, { release: REL, scope: 'teste' });
  const st = r.rows.reduce((m, x) => ((m[x.status] = (m[x.status] ?? 0) + 1), m), {});
  assert.equal(st.duplicate_curated, 69, JSON.stringify(st));
  assert.equal(r.report.curados.achados_na_base, 69);
  for (const x of r.rows) assert.equal(x.matched_venue_id, curated[Number(x.external_id.split('-')[1])].id);
});

test('deduplicação: longe demais ou nome diferente NÃO vira duplicata do curado', () => {
  const v = curated[0];
  const r = runPipeline([
    ov('far', v.name, 'bar', v.latitude + off(400), v.longitude),           // mesmo nome, 400 m: outro lugar (filial)
    ov('other', 'Padaria Totalmente Diferente', 'bar', v.latitude, v.longitude + off(10)),
  ], curated, { release: REL, scope: 'teste' });
  const by = Object.fromEntries(r.rows.map((x) => [x.external_id, x.status]));
  assert.notEqual(by.far, 'duplicate_curated');
  assert.notEqual(by.other, 'duplicate_curated');
});

test('deduplicação interna: mesmo nome até 60 m vira duplicata do de maior confiança', () => {
  const r = runPipeline([ov('a', 'Bar Gama', 'bar', -23.561, -46.69, { confidence: 0.95 }), ov('b', 'Bar Gama', 'bar', -23.561 + off(20), -46.69, { confidence: 0.7 })],
    curated, { release: REL, scope: 'teste' });
  const b = r.rows.find((x) => x.external_id === 'b');
  assert.equal(b.status, 'duplicate_internal');
  assert.equal(b.duplicate_of, placeId('overture', 'a'));
});

test('licença e proveniência: ODbL nunca é gravado; fontes permitidas vão por registro', () => {
  const r = runPipeline([
    ov('ok', 'Bar Delta', 'bar', -23.57, -46.66, { fontes: [...fonte(), ...fonte('Apache-2.0', 'Foursquare')] }),
    ov('odbl', 'Bar Épsilon', 'bar', -23.58, -46.66, { fontes: fonte('ODbL-1.0', 'OpenStreetMap') }),
    ov('mix', 'Bar Zeta', 'bar', -23.59, -46.66, { fontes: [...fonte(), ...fonte('ODbL-1.0', 'OpenStreetMap')] }),
    ov('none', 'Bar Eta', 'bar', -23.60, -46.66, { fontes: [] }),
  ], curated, { release: REL, scope: 'teste' });
  assert.deepEqual(r.rows.map((x) => x.external_id), ['ok']);
  assert.equal(r.report.excluidos_por_licenca, 3);
  const src = r.sources.filter((s) => s.base_place_id === placeId('overture', 'ok'));
  assert.deepEqual(src.map((s) => `${s.dataset}:${s.license}`).sort(), ['Foursquare:Apache-2.0', 'meta:CDLA-Permissive-2.0']);
  const sql = toIdempotentSql(r, { release: REL, scope: 'teste', filter: {}, venuesCount: 69 });
  assert.doesNotMatch(sql, /ODbL|OpenStreetMap|Bar Épsilon|Bar Zeta|Bar Eta/);
  assert.match(sql, /© Overture Maps Foundation/);
});

test('categorias: só as do escopo (restaurante fora) e tipos válidos no staging', () => {
  const r = runPipeline([ov('r', 'Cantina', 'restaurant', -23.57, -46.66), ov('m', 'Casa Som', 'music_venue', -23.571, -46.661)], curated, { release: REL, scope: 'teste' });
  assert.deepEqual(r.rows.map((x) => [x.external_id, x.fomo_kind]), [['m', 'musica_ao_vivo']]);
});

test('região aproximada só com dados nossos; etiquetas sugeridas só entre as existentes', () => {
  const pin = curated.find((v) => v.neighborhood === 'Pinheiros');
  assert.equal(regionOf(pin.latitude + off(100), pin.longitude, curated), 'Pinheiros');
  assert.equal(regionOf(-23.5505, -46.6333, []), 'Centro (aprox.)');
  assert.equal(regionOf(-23.45, -46.63, []), 'Zona Norte (aprox.)');
  assert.equal(regionOf(-23.68, -46.63, []), 'Zona Sul (aprox.)');
  assert.deepEqual(suggestedTags('Roda de Samba da Vila', 'bar'), ['samba']);
  assert.deepEqual(suggestedTags('Terraço Skybar', 'lounge'), ['rooftops']);
  assert.deepEqual(suggestedTags('Casa X', 'music_venue'), ['musica_ao_vivo']);
  assert.deepEqual(suggestedTags('Bar do Zé', 'bar'), []);
});

test('relatório: aproveitáveis = só candidatos limpos; amostra determinística para conferência', () => {
  const rows = Array.from({ length: 30 }, (_, i) => ov(`s-${i}`, `Bar Número ${i} Teste`, 'bar', -23.55 - i * 0.002, -46.65));
  const r = runPipeline(rows, curated, { release: REL, scope: 'teste' });
  assert.equal(r.report.aproveitaveis, r.rows.filter((x) => x.status === 'candidate').length);
  assert.ok(r.report.amostra.length > 0 && r.report.amostra.length <= 40);
  assert.deepEqual(runPipeline(rows, curated, { release: REL, scope: 'teste' }).report.amostra, r.report.amostra);
});

test('campos longos do Overture são cortados para caber nas regras da tabela (achado da cidade inteira)', () => {
  const longo = (n) => 'x'.repeat(n);
  const row = { id: 'long-0000000001', nome: longo(250), cat: 'bar', confidence: 0.9, lat: -23.55, lon: -46.63, release: '2026-12-16.0',
    enderecos: [{ freeform: longo(400), locality: longo(200), postcode: '01310-100 / 01310-200 / 01310-300' }], sites: [], telefones: ['1'], redes: [],
    fontes: [{ dataset: 'meta', record_id: 'r', property: '', license: 'CDLA-Permissive-2.0' }] };
  const { rows } = runPipeline([row], curated, { release: '2026-12-16.0', scope: 'teste-longo' });
  const r = rows.find((x) => x.external_id === row.id);
  assert.ok(r.name.length <= 200 && r.address.length <= 300 && r.locality.length <= 120);
  assert.ok(r.postcode === null || r.postcode.length <= 20);
});

test('relatório público não contém nome, endereço nem coordenada de estabelecimento', () => {
  const rows = [0, 1, 2].map((k) => ({ id: `pub-00000000${k}`, nome: `Bar Secreto Número ${k}`, cat: 'bar', confidence: 0.65, lat: -23.5501 - k * 0.01, lon: -46.6301,
    release: '2026-12-16.0', enderecos: [{ freeform: `Rua Escondida ${k}, 123`, postcode: '01310-100' }], sites: [], telefones: [], redes: [],
    fontes: [{ dataset: 'meta', record_id: 'r', property: '', license: 'CDLA-Permissive-2.0' }] }));
  const twin = { ...rows[0], id: 'pub-twin00001', nome: curated[0].name, lat: curated[0].latitude, lon: curated[0].longitude };
  const md = reportMarkdown(runPipeline([...rows, twin], curated, { release: '2026-12-16.0', scope: 'teste-publico' }).report);
  assert.ok(!/Bar Secreto|Rua Escondida|01310|-23\.5|-46\.6/.test(md), md);
  assert.ok(!md.includes(curated[0].name) && !md.includes(curated[5].name));
});

test('nome claramente não noturno vai para revisão; com palavra de noite, não', () => {
  const mk = (id, nome) => ({ id, nome, cat: 'bar', confidence: 0.95, lat: -23.70 - Number(id.slice(-1)) * 0.01, lon: -46.75, release: '2026-12-16.0',
    enderecos: [{ freeform: 'Rua A, 1' }], sites: ['x'], telefones: ['1'], redes: [], fontes: [{ dataset: 'meta', record_id: 'r', property: '', license: 'CDLA-Permissive-2.0' }] });
  const { rows } = runPipeline([mk('nn-000000001', 'Chaveiro Central'), mk('nn-000000002', 'Lanchonete da Praça'), mk('nn-000000003', 'Bar e Lanches do Zé'),
    mk('nn-000000004', 'Adega do Povo'), mk('nn-000000005', 'Agência Power Travel')], curated, { release: '2026-12-16.0', scope: 'teste-nome' });
  const st = Object.fromEntries(rows.map((r) => [r.external_id, r.status]));
  assert.equal(st['nn-000000001'], 'needs_review');
  assert.equal(st['nn-000000002'], 'needs_review');
  assert.equal(st['nn-000000005'], 'needs_review');
  assert.equal(st['nn-000000003'], 'candidate', 'boteco "bar e lanches" continua');
  assert.equal(st['nn-000000004'], 'candidate', 'adega é rolê na periferia');
});
