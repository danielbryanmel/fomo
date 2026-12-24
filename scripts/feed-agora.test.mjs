// node --experimental-strip-types --test scripts/feed-agora.test.mjs
// R5 · Feed "Agora": o que está acontecendo vem primeiro, sem inventar movimento.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { friendsOut, namesLine, rankNow, splitNow } from '../src/features/feed/feedNow.ts';

const it = (id, crowd, freshness, ageMin) => ({ id, name: id, crowd, freshness, ageMin });

test('sem relato válido, nada entra; fresco antes de envelhecendo; depois lotação e idade', () => {
  const r = rankNow([it('velho', 4, 'aging', 50), it('none', 4, 'none', null), it('cheio', 3, 'fresh', 10), it('lotado', 4, 'fresh', 20), it('lotado2', 4, 'fresh', 5)]);
  assert.deepEqual(r.map((x) => x.id), ['lotado2', 'lotado', 'cheio', 'velho']);
});

test('destaque só para fresco Cheio/Lotado; Tranquilo ou envelhecendo nunca viram "mais movimentado"', () => {
  assert.equal(splitNow([it('a', 4, 'fresh', 3)]).highlight.id, 'a');
  assert.equal(splitNow([it('a', 2, 'fresh', 3)]).highlight, null);
  assert.equal(splitNow([it('a', 4, 'aging', 40)]).highlight, null);
  assert.equal(splitNow([it('a', null, 'fresh', 3)]).highlight, null);
  const s = splitNow([it('a', 4, 'fresh', 3), it('b', 3, 'fresh', 3), it('c', 1, 'fresh', 3), it('d', 2, 'aging', 3), it('e', 2, 'fresh', 1), it('f', 1, 'aging', 1)], 4);
  assert.equal(s.highlight.id, 'a');
  assert.equal(s.others.length, 4);
  assert.equal(s.total, 6);
  assert.deepEqual(splitNow([]), { highlight: null, others: [], total: 0 });
});

test('amigos: só lugares com amigo, mais gente primeiro, primeiro nome', () => {
  const r = friendsOut([
    { venueId: 'v1', venueName: 'Bar A', friends: [{ displayName: 'Lia Martins', username: 'lia', sinceMin: 30 }] },
    { venueId: 'v2', venueName: 'Bar B', friends: [] },
    { venueId: 'v3', venueName: 'Bar C', friends: [{ displayName: null, username: 'caio', sinceMin: 12 }, { displayName: 'Bia T', username: 'bia', sinceMin: 40 }] },
  ]);
  assert.deepEqual(r.map((x) => [x.venueId, x.count, x.sinceMin]), [['v3', 2, 12], ['v1', 1, 30]]);
  assert.deepEqual(r[0].names, ['caio', 'Bia']);
  // a mesma pessoa em dois lugares: vale o check-in mais recente
  const d = friendsOut([
    { venueId: 'x', venueName: 'X', friends: [{ displayName: 'Lia', username: 'lia', sinceMin: 50 }] },
    { venueId: 'y', venueName: 'Y', friends: [{ displayName: 'Lia', username: 'lia', sinceMin: 10 }] },
  ]);
  assert.deepEqual(d.map((x) => x.venueId), ['y']);
  assert.equal(namesLine(['Lia']), 'Lia');
  assert.equal(namesLine(['Lia', 'Caio']), 'Lia e Caio');
  assert.equal(namesLine(['Lia', 'Caio', 'Bia', 'Téo']), 'Lia, Caio e mais 2');
});

const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const feed = code(readFileSync(new URL('../src/app/(tabs)/feed.tsx', import.meta.url), 'utf8'));
const now = code(readFileSync(new URL('../src/features/feed/FeedNow.tsx', import.meta.url), 'utf8'));

test('Feed: "Agora" antes de stories e posts; ranking, retrospectiva e sugestões no fim', () => {
  const head = feed.slice(feed.indexOf('ListHeaderComponent'), feed.indexOf('onEndReached'));
  assert.ok(head.indexOf('<FeedNow />') < head.indexOf('<StoriesTray />'));
  assert.ok(!head.includes('<NightRanking') && !head.includes('<YearPromo') && !head.includes('<SuggestionsStrip'));
  const foot = feed.slice(feed.indexOf('ListFooterComponent'));
  for (const c of ['<SuggestionsStrip />', '<NightRanking />', '<YearPromo />']) assert.ok(foot.includes(c), c);
});

test('FeedNow: dados reais (venues_live + friendsNow), não mede map_ready, vazio honesto com "Tô aqui"', () => {
  assert.match(now, /useLiveVenues\(region, location\.origin, null, '', \{ measure: false \}\)/);
  assert.match(now, /repositories\.venues\.friendsNow\(id\)/);
  assert.match(now, /quietCopy\(/);
  assert.match(now, /router\.push\('\/aqui'\)/);
  assert.doesNotMatch(now, /\bXP\b|[Nn]ível|[Rr]anking|Hall/);
});
