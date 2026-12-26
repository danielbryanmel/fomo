// node --test scripts/places/import-pilot.test.mjs — deduplicação, licenças e SQL da importação do piloto (B2b).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDb } from '../schema-diff.mjs';
import { classify, meters, nameSim, toSql } from './import-pilot.mjs';

const REL = '2026-12-16.0';
const fonte = (license = 'CDLA-Permissive-2.0', dataset = 'meta') => [{ dataset, record_id: 'r', property: '', license }];
const ov = (id, nome, cat, lat, lon, extra = {}) => ({ id, nome, cat, confidence: 0.9, lat, lon, release: REL,
  enderecos: [{ freeform: 'Rua X, 1', locality: 'São Paulo', postcode: '01000-000' }], telefones: ['+55 11 0000-0000'], sites: [], redes: [],
  fontes: fonte(), ...extra });
const curados = [
  { id: '11111111-1111-1111-1111-111111111111', name: 'Bar Brahma', latitude: -23.5432, longitude: -46.6420 },
  { id: '22222222-2222-2222-2222-222222222222', name: 'Ó do Borogodó', latitude: -23.5617, longitude: -46.6901 },
];

test('nomes e distâncias', () => {
  assert.equal(nameSim('Ó do Borogodó', 'O DO BOROGODO'), 1);
  assert.ok(nameSim('Bar Brahma', 'Brahma Bar e Restaurante') >= 0.6);
  assert.ok(nameSim('Bar do Zé', 'Boteco da Maria') < 0.35);
  assert.ok(Math.abs(meters(-23.5432, -46.642, -23.5432, -46.6413) - 71) < 3);
});

test('duplicata de curado é ligada ao curado e não o altera', () => {
  const { rows } = classify([ov('gers-00000001', 'Brahma Bar', 'bar', -23.5434, -46.6422)], curados, { release: REL });
  assert.equal(rows[0].status, 'duplicate_curated');
  assert.equal(rows[0].matched_venue_id, curados[0].id);
});

test('nome contido no do curado não junta sozinho: vai para revisão', () => {
  const { rows } = classify([ov('gers-00000020', 'Sirène Ó do Borogodó', 'bar', -23.5619, -46.6903)], curados, { release: REL });
  assert.equal(rows[0].status, 'needs_review');
  assert.ok(rows[0].review_flags.includes('possivel_duplicata_curado'));
});

test('"Mané Qué Mé" não é nome de empresa; "Bar X Ltda ME" é', () => {
  const { rows } = classify([ov('gers-00000021', 'Mané Qué Mé', 'bar', -23.58, -46.65), ov('gers-00000022', 'Bar X Ltda ME', 'bar', -23.585, -46.655)], curados, { release: REL });
  assert.ok(!rows.find((r) => r.name === 'Mané Qué Mé').review_flags.includes('nome_de_empresa'));
  assert.ok(rows.find((r) => r.name === 'Bar X Ltda ME').review_flags.includes('nome_de_empresa'));
});

test('perto de curado com nome parecido só pela metade vai para revisão', () => {
  const { rows } = classify([ov('gers-00000002', 'Borogodó Samba Clube Noturno', 'dance_club', -23.5619, -46.6903)], curados, { release: REL });
  assert.ok(['needs_review', 'duplicate_curated'].includes(rows[0].status));
});

test('duplicata interna fica com o de maior confiança', () => {
  const a = ov('gers-00000003', 'Bar Novo', 'bar', -23.55, -46.66, { confidence: 0.95 });
  const b = ov('gers-00000004', 'Bar Novo', 'bar', -23.5502, -46.6601, { confidence: 0.7 });
  const { rows } = classify([b, a], curados, { release: REL });
  const keep = rows.find((r) => r.external_id === 'gers-00000003');
  const dup = rows.find((r) => r.external_id === 'gers-00000004');
  assert.equal(keep.status, 'candidate');
  assert.equal(dup.status, 'duplicate_internal');
  assert.equal(dup.duplicate_of, keep.id);
});

test('licença ODbL ou sem fonte: nada do registro é gravado', () => {
  const { rows, sources, excluded } = classify([
    ov('gers-00000005', 'Bar OSM', 'bar', -23.55, -46.67, { fontes: fonte('ODbL-1.0', 'OpenStreetMap') }),
    ov('gers-00000006', 'Bar Sem Fonte', 'bar', -23.551, -46.671, { fontes: [] }),
  ], curados, { release: REL });
  assert.equal(rows.length, 0, 'nada do registro é gravado');
  assert.equal(sources.length, 0);
  assert.equal(excluded.length, 2);
});

test('restaurante fica fora; music_venue pede confirmação; empresa vai para revisão', () => {
  const { rows } = classify([
    ov('gers-00000007', 'Cantina', 'restaurant', -23.55, -46.65),
    ov('gers-00000008', 'Casa de Shows', 'music_venue', -23.552, -46.652),
    ov('gers-00000009', 'XYZ COMERCIO DE BEBIDAS LTDA', 'bar', -23.553, -46.653),
  ], curados, { release: REL });
  assert.equal(rows.length, 2);
  assert.ok(rows.find((r) => r.source_category === 'music_venue').review_flags.includes('confirmar_musica_ao_vivo'));
  assert.equal(rows.find((r) => r.external_id === 'gers-00000009').status, 'needs_review');
});

test('SQL grava no PGlite, confere curados e desfaz apagando o lote', async () => {
  const db = await buildDb();
  for (const v of curados) {
    await db.query("insert into public.venues (id, name, kind, address, latitude, longitude) values ($1, $2, 'bar', $3, $4, $5)", [v.id, v.name, `End ${v.name}`, v.latitude, v.longitude]);
  }
  const n = (await db.query('select count(*)::int n from public.venues')).rows[0].n;
  const res = classify([
    ov('gers-00000010', 'Brahma Bar', 'bar', -23.5434, -46.6422),
    ov('gers-00000011', 'Bar Novo', 'bar', -23.55, -46.66, { fontes: [...fonte(), ...fonte('Apache-2.0', 'Foursquare')] }),
    ov('gers-00000012', 'Bar Novo', 'bar', -23.5501, -46.6601, { confidence: 0.7 }),
    ov('gers-00000013', 'Bar OSM', 'bar', -23.56, -46.67, { fontes: fonte('ODbL-1.0', 'OpenStreetMap') }),
  ], curados, { release: REL });
  await db.exec(toSql(res, { release: REL, scope: 'teste', filter: {}, venuesCount: n }));
  const c = (await db.query("select count(*)::int n, count(*) filter (where status = 'duplicate_curated')::int dc, count(*) filter (where status = 'duplicate_internal')::int di, count(*) filter (where status = 'rejected')::int rj from private.base_places")).rows[0];
  assert.deepEqual(c, { n: 3, dc: 1, di: 1, rj: 0 });
  const lic = (await db.query('select license, count(*)::int n from private.base_place_sources group by 1 order by 1')).rows;
  assert.deepEqual(lic, [{ license: 'Apache-2.0', n: 1 }, { license: 'CDLA-Permissive-2.0', n: 3 }]);
  assert.equal((await db.query('select count(*)::int n from public.venues')).rows[0].n, n);
  await db.query('delete from private.place_import_batches where id = $1', [res.batchId]);
  const sobra = (await db.query('select (select count(*) from private.base_places)::int + (select count(*) from private.base_place_sources)::int n')).rows[0].n;
  assert.equal(sobra, 0);
  await db.close();
});
