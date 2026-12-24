// node --test scripts/a11y.test.mjs
// Acessibilidade: regras que impedem a volta dos problemas achados na varredura de 24/12 (axe em 25 telas × 2 temas).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const ROOT = new URL('../src/', import.meta.url).pathname;
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(f) && files.push(p); } })(ROOT);
const src = Object.fromEntries(files.map((f) => [f.slice(ROOT.length), readFileSync(f, 'utf8')]));
const tags = (s, name) => [...s.matchAll(new RegExp(`<${name}\\b[\\s\\S]*?\\/>`, 'g'))].map((m) => m[0]); // até o "/>" (props podem ter "=>")

test('toda <Image> tem texto alternativo (descrição ou "" se decorativa) — axe image-alt', () => {
  const bad = [];
  for (const [f, s] of Object.entries(src)) for (const t of tags(s, 'Image')) if (!/accessibilityLabel|alt=/.test(t)) bad.push(f);
  assert.deepEqual(bad, []);
});

test('toda <ProgressBar> tem nome — axe aria-progressbar-name', () => {
  const bad = [];
  for (const [f, s] of Object.entries(src)) for (const t of tags(s, 'ProgressBar')) if (!/accessibilityLabel=/.test(t)) bad.push(f);
  assert.deepEqual(bad, []);
});

test('role="switch" e role="radio" anunciam o estado com aria-checked — axe aria-required-attr', () => {
  for (const [f, s] of Object.entries(src)) if (/accessibilityRole="(switch|radio)"/.test(s)) assert.match(s, /aria-checked=/, f);
});

test('rosa como COR DE TEXTO usa magentaInk (o magenta da marca não passa 4,5:1 em texto pequeno)', () => {
  const bad = [];
  for (const [f, s] of Object.entries(src)) {
    for (const m of s.matchAll(/<Text\b[^>]*style=\{[^}]*color: colors\.(accent|accentPink)\b/g)) bad.push(`${f}: ${m[0].slice(0, 60)}`);
  }
  assert.deepEqual(bad, []);
});

test('folha do mapa: sem role=slider (alça é botão com aria-expanded, fundo decorativo)', () => {
  const s = src['app/(tabs)/index.tsx'];
  assert.match(s, /accessibilityRole=\{null\}/);
  assert.match(s, /handleComponent=/);
  assert.match(s, /backgroundComponent=/);
  const h = src['features/explore/MapSheetHandle.tsx'];
  assert.match(h, /accessibilityRole="button"/);
  assert.match(h, /accessibilityState=\{\{ expanded \}\}/);
  assert.match(h, /height: minTouch/);
});

test('botão voltar do cabeçalho tem 44 px e cor do tema', () => {
  const s = src['app/_layout.tsx'];
  assert.match(s, /width: minTouch, height: minTouch/);
  assert.doesNotMatch(s.slice(s.indexOf('function HeaderBack')), /rgba\(255,255,255/);
});

test('linha de notificação não aninha controles (nested-interactive)', () => {
  const s = src['app/notifications.tsx'];
  assert.doesNotMatch(s, /<Text variant="bodyStrong" onPress=/);
  assert.match(s, /<View style=\{\[styles\.row, fresh && styles\.fresh\]\}>/);
});

test('aria-label em View sem papel não é permitido nos casos corrigidos (aria-prohibited-attr)', () => {
  assert.match(src['components/post/RatingStars.tsx'], /accessibilityRole="image" accessibilityLabel=\{`Avaliação/);
  assert.match(src['app/onboarding.tsx'], /accessibilityRole="image" accessibilityLabel=\{`Passo/);
});

test('IconButton "filled" (fundo escuro fixo, para cima de foto/mapa) nunca usa ícone na cor do tema', () => {
  const bad = [];
  for (const [f, s] of Object.entries(src)) for (const t of tags(s, 'IconButton')) if (/variant="filled"/.test(t) && /color=\{colors\.text\}/.test(t)) bad.push(f);
  assert.deepEqual(bad, []);
  assert.doesNotMatch(src['components/ui/NotificationBell.tsx'], /variant="filled"/);
});
