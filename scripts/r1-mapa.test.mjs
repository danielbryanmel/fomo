// node --test scripts/r1-mapa.test.mjs
// R1 · Mapa premium (direção C, "comando na base"): regras que o código da tela tem de manter.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
// R1.1: a tela foi dividida; as regras valem para a tela + as partes que saíram dela
const screen = ['src/app/(tabs)/index.tsx', 'src/features/explore/MapTopBar.tsx', 'src/features/explore/MapSearchField.tsx', 'src/features/explore/MapFilterChips.tsx', 'src/features/explore/MapNowBlock.tsx']
  .map((p) => code(read(p))).join('\n');
const nowCard = code(read('src/features/explore/LiveNowCard.tsx'));
const peek = code(read('src/features/venues/VenuePeekCard.tsx'));
const map = read('src/components/map/ExploreMap.web.tsx');

for (const [name, s] of Object.entries({ 'tela do mapa': screen, LiveNowCard: nowCard, VenuePeekCard: peek })) {
  test(`${name}: só tokens da R0 (sem hex, rgba, tamanho de letra ou raio literal)`, () => {
    assert.deepEqual(s.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [], []);
    assert.deepEqual(s.match(/fontSize:\s*\d/g) ?? [], []);
    assert.deepEqual(s.match(/borderRadius:\s*\d/g) ?? [], []);
  });
}

test('carrossel "Acontecendo agora" só recebe lugares com relato válido', () => {
  assert.match(screen, /const withLive = useMemo\(\(\) => live\.items\.filter\(\(i\) => i\.view\.freshness !== 'none'\)/);
  assert.match(screen, /\[\.\.\.withLive\][\s\S]*?\.sort\(/);
  assert.match(screen, /<MapNowBlock cards=\{nowCards\}/);
  assert.match(screen, /cards\.map\(/);
});

test('carrossel ordena pela lotação (Lotado primeiro), não pela ordem da consulta', () => {
  assert.match(screen, /\(b\.view\.crowd \?\? 0\) - \(a\.view\.crowd \?\? 0\)/);
});

test('busca fica na folha e abre a folha inteira ao focar (teclado não cobre resultados)', () => {
  assert.match(screen, /onFocus=\{\(\) => \{ setSearchFocus\(true\); openSearch\(\); \}\}/);
  assert.match(screen, /<MapSearchField/);
  assert.match(screen, /function openSearch\(\) \{\s*sheetRef\.current\?\.snapToIndex\(2\)/);
});

test('o cartão do lugar ocupa o lugar da folha e mantém as três ações', () => {
  assert.match(screen, /minHeight=\{collapsed\}/);
  for (const label of ['Contar como está', 'Ver lugar', 'Como chegar']) assert.ok(peek.includes(`label="${label}"`), label);
});

test('preserva busca, região, categorias, rolês, filtros, localização e estados vazios', () => {
  for (const s of ['PlacePicker', 'FilterSheet', 'tags.data', 'setShowEvents', 'location.request()', 'NearbyCheckinCard', 'BasePeekCard', 'StateView', "analytics.log('search'", "analytics.log('chip_selected'"]) {
    assert.ok(screen.includes(s), s);
  }
});

test('etiqueta do mapa nunca passa da borda: troca de lado ou encolhe com reticências', () => {
  assert.match(map, /const flipAtEdge = /);
  assert.match(map, /flipAtEdge\(it\.el, lab\)/);
  assert.match(map, /box-sizing: border-box; max-width: 220px/);
});

test('movimento reduzido continua desligando pulso e entrada dos pins', () => {
  assert.match(map, /@media \(prefers-reduced-motion: reduce\)/);
});
