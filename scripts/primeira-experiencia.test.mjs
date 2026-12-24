// node --experimental-strip-types --test scripts/primeira-experiencia.test.mjs
// Primeira experiência: o app vazio diz a verdade, explica como acender o mapa e não inventa atividade.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FIRST_STEPS, isNight, quietCopy } from '../src/features/firstRun/firstRun.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const INVENTA = /lotad|cheio|bombando|costuma|amigos (est|lá)|\d+ pessoas|seguidores/i;

test('mapa vazio: de noite convida a ser a primeira pessoa; de dia explica quando acende', () => {
  const n = quietCopy({ hour: 22, firstTime: false });
  const d = quietCopy({ hour: 14, firstTime: false });
  assert.match(n.body, /primeira pessoa/);
  assert.match(d.body, /noite/);
  assert.equal(n.cta, 'Tô aqui');
  for (const c of [n, d]) assert.doesNotMatch(`${c.title} ${c.body}`, INVENTA);
  assert.equal(isNight(4), true); assert.equal(isNight(5), false); assert.equal(isNight(18), true);
});

test('os 3 passos só aparecem para quem nunca mandou relato neste aparelho', () => {
  assert.deepEqual(quietCopy({ hour: 23, firstTime: true }).steps, FIRST_STEPS);
  assert.equal(quietCopy({ hour: 23, firstTime: false }).steps, null);
  assert.equal(FIRST_STEPS.length, 3);
  assert.match(FIRST_STEPS[0], /Tô aqui/);
});

test('relato enviado marca o aparelho (o tutorial some)', () => {
  assert.match(read('src/app/report/[id].tsx'), /notifyLiveChanged\(\);\n\s*markReportedHere\(\);/);
});

test('introdução: 3 passos, exemplos marcados, sem lugar real com lotação e sem perfil fictício', () => {
  const s = code(read('src/app/onboarding.tsx'));
  const steps = s.slice(s.indexOf('export const STEPS'), s.indexOf('export default function'));
  assert.equal((steps.match(/\{ art:/g) ?? []).length, 3);
  assert.ok((s.match(/<ExampleTag \/>/g) ?? []).length >= 2);
  const reais = [...read('src/repositories/mock/venuesData.ts').matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
  for (const n of reais) assert.ok(!s.includes(`'${n}'`), `lugar real na introdução: ${n}`);
  assert.doesNotMatch(s, /seguidores|lia\.noturna|Credibilidade|Theatro Municipal|Central 1926/);
  assert.match(steps, /No começo, o mapa é você/);
});

test('bloco vazio do mapa leva ao "Tô aqui" e não depende de dado inventado', () => {
  const s = read('src/features/explore/MapNowBlock.tsx');
  assert.match(s, /router\.push\('\/aqui'\)/);
  assert.match(s, /quietCopy\(\{ hour: new Date\(\)\.getHours\(\), firstTime \}\)/);
});
