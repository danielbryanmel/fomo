// node --test scripts/ds-catraca.test.mjs
// Design system: "catraca" — os valores soltos (fora dos tokens do R0) só podem DIMINUIR.
// Linha de base medida em 24/12 sobre a cadeia até #22. Ao corrigir telas, abaixe os números aqui.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const ROOT = new URL('../src/', import.meta.url).pathname;
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(f) && files.push(p); } })(ROOT);
const all = files.filter((f) => !f.includes('/theme/') && !f.endsWith('design-system.tsx')).map((f) => readFileSync(f, 'utf8'));
const count = (re) => all.reduce((n, s) => n + (s.match(re) ?? []).length, 0);

const BASE = { fontSize: 63, borderRadius: 67, cor: 65, hitSlop: 22 };

test('tamanho de letra solto não aumenta (use as variantes de Text)', () => {
  const n = count(/fontSize:\s*\d/g); assert.ok(n <= BASE.fontSize, `${n} > ${BASE.fontSize}`);
});
test('raio solto não aumenta (use radius.*)', () => {
  const n = count(/borderRadius:\s*\d/g); assert.ok(n <= BASE.borderRadius, `${n} > ${BASE.borderRadius}`);
});
test('cor solta (hex/rgba) não aumenta (use colors.*)', () => {
  const n = count(/'#[0-9a-fA-F]{3,8}'|rgba?\(/g); assert.ok(n <= BASE.cor, `${n} > ${BASE.cor}`);
});
test('hitSlop não aumenta (não existe na web: o alvo precisa ter 44 px de verdade)', () => {
  const n = count(/hitSlop/g); assert.ok(n <= BASE.hitSlop, `${n} > ${BASE.hitSlop}`);
});
