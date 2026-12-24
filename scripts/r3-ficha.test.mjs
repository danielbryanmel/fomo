// node --experimental-strip-types --test scripts/r3-ficha.test.mjs
// R3 · Ficha do lugar: estados (lógica pura) e regras da tela.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HEADLINE_COPY, needsPlaceConfirmation, venueHeadline, venueSections } from '../src/features/venues/venueState.ts';

const h = (o) => venueHeadline({ freshness: 'none', crowd: null, reportsCount: 0, eventNow: false, ...o });

test('estado principal: cada combinação real tem um estado, sem inventar lotação', () => {
  assert.equal(h({ freshness: 'fresh', crowd: 3, reportsCount: 4 }), 'ao_vivo');
  assert.equal(h({ freshness: 'fresh', crowd: null, reportsCount: 1 }), 'confirmando');
  assert.equal(h({ freshness: 'aging', crowd: 3, reportsCount: 4 }), 'desatualizado');
  assert.equal(h({ freshness: 'aging', crowd: null, reportsCount: 1, eventNow: true }), 'desatualizado');
  assert.equal(h({ eventNow: true }), 'role_sem_relato');
  assert.equal(h({}), 'quieto');
  // relato vencido (none) nunca vira ao vivo, mesmo com lotação antiga no objeto
  assert.equal(h({ freshness: 'none', crowd: 4, reportsCount: 9 }), 'quieto');
  assert.equal(h({ freshness: 'none', crowd: 4, reportsCount: 9, eventNow: true }), 'role_sem_relato');
});

test('textos: estados vazios convidam a contar e nenhum afirma movimento', () => {
  for (const k of ['confirmando', 'role_sem_relato', 'quieto']) {
    assert.ok(HEADLINE_COPY[k].body.length > 20, k);
    assert.doesNotMatch(HEADLINE_COPY[k].body, /lotado|cheio|bombando/i, k);
  }
  assert.match(HEADLINE_COPY.desatualizado.body, /pode ter mudado/);
  for (const c of Object.values(HEADLINE_COPY)) assert.equal(c.cta, 'Tô aqui');
});

test('seções: "agora" primeiro, vazio não ocupa espaço, amigos antes da linha da noite', () => {
  const base = { headline: 'quieto', timelineHours: 0, friendsCount: 0, photosCount: 0, upcomingCount: 0 };
  assert.deepEqual(venueSections(base), ['agora', 'roles', 'sobre']);
  assert.deepEqual(venueSections({ ...base, timelineHours: 3, friendsCount: 2, photosCount: 5 }), ['agora', 'amigos', 'noite', 'fotos', 'roles', 'sobre']);
});

test('lugar colocado pela galera sem fonte pede confirmação; com fonte da equipe, não', () => {
  assert.equal(needsPlaceConfirmation({ sourceUrl: null }, { username: 'x' }), true);
  assert.equal(needsPlaceConfirmation({ sourceUrl: 'https://a' }, { username: 'x' }), false);
  assert.equal(needsPlaceConfirmation({ sourceUrl: null }, null), false);
});

const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const screen = code(readFileSync(new URL('../src/app/venue/[id].tsx', import.meta.url), 'utf8'));
const block = code(readFileSync(new URL('../src/features/venues/VenueNowBlock.tsx', import.meta.url), 'utf8'));

test('tela: só tokens do R0 (sem hex, rgba, tamanho de letra ou raio literal)', () => {
  for (const s of [screen, block]) {
    assert.deepEqual(s.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [], []);
    assert.deepEqual(s.match(/fontSize:\s*\d/g) ?? [], []);
    assert.deepEqual(s.match(/borderRadius:\s*\d/g) ?? [], []);
  }
});

test('tela: "Tô aqui" fixo no rodapé, ações e conteúdos preservados', () => {
  assert.match(screen, /styles\.bar/);
  assert.match(screen, /label=\{opening \? 'Abrindo…' : 'Tô aqui'\}/);
  for (const s of ['openNight', 'Como chegar', 'Sugerir rolê', 'Ver fonte', 'PostGrid', 'EventCard', 'VenueNowBlock', 'moderate(', 'credit.data', "geoPrecision === 'rua'"]) assert.ok(screen.includes(s), s);
  assert.match(screen, /<VenueNowBlock venueId=\{v\.id\} eventNow=\{eventNow\} \/>/);
});

test('bloco Agora usa o estado testado e mantém relato, amigos e linha da noite', () => {
  assert.match(block, /venueHeadline\(\{ freshness: fresh/);
  for (const s of ['Contar como está', 'VenueFriendsNow', 'data.timeline', 'pode ter mudado', 'serverTime']) assert.ok(block.includes(s), s);
});
