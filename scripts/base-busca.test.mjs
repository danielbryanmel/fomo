// node --test scripts/base-busca.test.mjs
// Base de lugares no app: leitura segura do base.json e busca local por nome (lógica real, não regex no código).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fold, parseBase, searchBase } from '../src/features/map/baseData.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const P = (id, name, kind = 'bar', lon = -46.64, lat = -23.55) => [id, name, kind, lon, lat];

test('arquivo inválido ou ausente = base vazia, sem erro', () => {
  for (const j of [null, undefined, {}, { lugares: 'x' }, '<!doctype html>', 42]) assert.deepEqual(parseBase(j), { places: [], dropped: 0 });
});

test('linha quebrada é descartada; tipo desconhecido vira "lugar"', () => {
  const { places, dropped } = parseBase({ lugares: [
    P('a', 'Bar Bom'), P('b', '   '), P('c', 'Sem coordenada', 'bar', NaN, -23.5), P('d', 'Fora de SP', 'bar', -43.2, -22.9),
    P('a', 'Repetido'), ['e', 'Curto'], P('f', 'Tipo estranho', 'restaurante'), P('g', '  Espaços   demais  '), 'lixo',
  ] });
  assert.deepEqual(places.map((p) => p.id), ['a', 'f', 'g']);
  assert.equal(dropped, 6);
  assert.equal(places[1].kind, 'lugar');
  assert.equal(places[2].name, 'Espaços demais');
});

test('a base real gerada pelo pipeline passa inteira pela validação', () => {
  let j;
  try { j = JSON.parse(read('public/lugares/base.json')); } catch { return; } // branch sem base: nada a conferir
  const { places, dropped } = parseBase(j);
  assert.equal(dropped, 0);
  assert.equal(places.length, j.total);
  assert.equal(j.fonte.atribuicao, '© Overture Maps Foundation');
});

test('busca: sem acento, por começo de palavra, mais perto primeiro', () => {
  const base = parseBase({ lugares: [
    P('1', 'Bar do Zé', 'bar', -46.70, -23.60), P('2', 'Boteco do Zé', 'bar', -46.64, -23.55), P('3', 'Zé Bar', 'bar', -46.64, -23.551),
    P('4', 'Bar Brahma', 'bar', -46.643, -23.544), P('5', 'Ateliê Zebra', 'lugar', -46.64, -23.55), P('6', 'Sabor Zéfiro', 'bar'),
  ] }).places;
  const ref = { lat: -23.55, lon: -46.64 };
  assert.deepEqual(searchBase(base, 'ze', ref).map((h) => h.id), ['3', '5', '2', '6', '1']); // "Zé Bar" começa com "ze"; depois por distância e, no empate, A–Z
  assert.deepEqual(searchBase(base, 'BAR DO ZE', ref).map((h) => h.id), ['1']);
  assert.deepEqual(searchBase(base, 'do ze', ref).map((h) => h.id), ['2', '1']);
  assert.deepEqual(searchBase(base, 'z', ref), [], 'menos de 2 letras não busca');
  assert.equal(searchBase(base, 'bar', ref, 2).length, 2, 'respeita o limite');
  assert.equal(searchBase(base, 'brahma', ref, 20, ['Bar Brahma']).length, 0, 'não repete lugar curado já listado');
  assert.equal(fold('  Pão  de Açúcar!'), 'pao de acucar');
});

test('busca nos 8 mil lugares reais é rápida', () => {
  let j;
  try { j = JSON.parse(read('public/lugares/base.json')); } catch { return; }
  const base = parseBase(j).places;
  const t = performance.now();
  for (const q of ['bar', 'samba', 'boteco', 'pub', 'zé', 'vila madalena', 'chopp']) searchBase(base, q, { lat: -23.55, lon: -46.64 });
  const ms = (performance.now() - t) / 7;
  assert.ok(ms < 40, `${ms.toFixed(1)} ms por busca`);
});

test('o app usa a leitura segura e a busca local (não só os curados)', () => {
  const hook = read('src/features/map/useBasePlaces.ts');
  assert.match(hook, /parseBase\(/);
  assert.match(hook, /content-type/i, 'confere que veio JSON (SPA devolve HTML 200 quando o arquivo não existe)');
  const screen = read('src/app/(tabs)/index.tsx');
  assert.match(screen, /useBaseSearch\(/);
  assert.match(read('src/features/map/useBaseSearch.ts'), /searchBase\(/);
  assert.match(read('src/features/explore/sheetRows.ts'), /ainda não confirmados/);
});

test('tocar num resultado da base recolhe a folha e mostra o cartão (não fica escondido atrás da lista)', () => {
  const screen = read('src/app/(tabs)/index.tsx');
  const fn = screen.slice(screen.indexOf('function selectBase'), screen.indexOf('function selectVenue'));
  assert.match(fn, /sheetRef\.current\?\.snapToIndex\(0\)/);
  assert.match(fn, /setBaseId\(hit\.id\)/);
  assert.match(fn, /animateTo\(/);
});

test('com o cartão da base aberto, o botão de localização sobe acima dele (não cobre o cartão)', () => {
  const screen = read('src/app/(tabs)/index.tsx');
  assert.match(screen, /onHeight=\{setBaseCardH\}/);
  assert.match(screen, /styles\.locate, \{ bottom: overlayBottom \+ spacing\.md \+ \(basePick && baseCardH \? baseCardH \+ spacing\.sm : 0\) \}/);
});
