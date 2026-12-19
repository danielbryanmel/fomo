// node --test scripts/profile-cols.test.mjs — 1.2: o app só pede colunas públicas de profiles (o banco recusa o resto).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const files = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|js)$/.test(f) ? [p] : []; });
const app = [...files(join(root, 'src')), ...files(join(root, 'api'))].filter((f) => !f.includes('/mock'));

test('nenhuma consulta pede o perfil inteiro (profiles(*) ou select("*") em profiles)', () => {
  const bad = app.filter((f) => /profiles(![a-z_]+)?\(\*\)|from\('profiles'\)\.select\('\*'\)/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad.map((f) => f.replace(root, '')), []);
});

test('PROFILE_COLS do app = colunas liberadas pela migração 1.2', () => {
  const app = readFileSync(join(root, 'src/repositories/supabase/mappers.ts'), 'utf8').match(/PROFILE_COLS = '([^']+)'/)[1].split(/,\s*/).sort();
  const mig = readFileSync(join(root, 'supabase/migrations/20261221000100_profile_privacy.sql'), 'utf8')
    .match(/grant select \(([^)]+)\) on public\.profiles to anon, authenticated/)[1].split(/,\s*/).sort();
  assert.deepEqual(app, mig);
});

test('colunas privadas nunca são pedidas direto à tabela', () => {
  const priv = ['discreet_mode', 'invited_by', 'invite_rewarded', 'default_checkin_visibility', 'push_nudges', 'pronoun', 'is_moderator', 'username_changes'];
  const bad = app.filter((f) => {
    const s = readFileSync(f, 'utf8');
    return [...s.matchAll(/from\('profiles'\)\s*\.select\(([^)]*)\)/g)]
      .some((m) => priv.some((c) => m[1].includes(c)) && !s.slice(Math.max(0, m.index - 200), m.index).includes('legado pré-1.2'));
  });
  assert.deepEqual(bad.map((f) => f.replace(root, '')), []);
});
