// node --test scripts/supabase-target.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildCommit, DEV, PROD_REF, refOf, resolveSupabaseEnv } from './supabase-target.mjs';

const PROD_URL = `https://${PROD_REF}.supabase.co`;
const vercelVars = { EXPO_PUBLIC_SUPABASE_URL: PROD_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_prod', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon_prod' };

test('Preview usa o fomo-dev mesmo com as variáveis de produção na Vercel', () => {
  const r = resolveSupabaseEnv({ ...vercelVars, VERCEL_ENV: 'preview' });
  assert.equal(refOf(r.EXPO_PUBLIC_SUPABASE_URL), DEV.ref);
  assert.equal(r.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, DEV.publishableKey);
  assert.equal(r.EXPO_PUBLIC_SUPABASE_ANON_KEY, '');
});

test('Development usa o fomo-dev', () => {
  assert.equal(refOf(resolveSupabaseEnv({ ...vercelVars, VERCEL_ENV: 'development' }).EXPO_PUBLIC_SUPABASE_URL), DEV.ref);
});

test('Produção usa exatamente as variáveis da Vercel', () => {
  const r = resolveSupabaseEnv({ ...vercelVars, VERCEL_ENV: 'production' });
  assert.equal(r.EXPO_PUBLIC_SUPABASE_URL, PROD_URL);
  assert.equal(r.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, 'sb_publishable_prod');
  assert.equal(r.forced, null);
});

test('Fora da Vercel (local) nada é forçado', () => {
  assert.equal(resolveSupabaseEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' }).EXPO_PUBLIC_SUPABASE_URL, 'https://abc.supabase.co');
});

test('api/og.js usa os mesmos valores do fomo-dev e a mesma regra', () => {
  const og = readFileSync(new URL('../api/og.js', import.meta.url), 'utf8');
  assert.ok(og.includes(`'${DEV.url}'`) && og.includes(`'${DEV.publishableKey}'`));
  assert.match(og, /VERCEL_ENV !== 'production'/);
});

const check = (env) => spawnSync(process.execPath, [new URL('./check-env.mjs', import.meta.url).pathname], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });

test('trava: Preview com URL de produção falha; Produção com outro banco falha', () => {
  assert.equal(check({ VERCEL_ENV: 'preview', EXPO_PUBLIC_SUPABASE_URL: PROD_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' }).status, 1);
  assert.equal(check({ VERCEL_ENV: 'production', EXPO_PUBLIC_SUPABASE_URL: DEV.url, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' }).status, 1);
  assert.equal(check({ VERCEL_ENV: 'preview', EXPO_PUBLIC_SUPABASE_URL: DEV.url, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' }).status, 0);
  assert.equal(check({ VERCEL_ENV: 'production', EXPO_PUBLIC_SUPABASE_URL: PROD_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' }).status, 0);
});

test('commit do build: 7 caracteres do SHA da Vercel, vazio se ausente ou estranho', () => {
  assert.equal(buildCommit({ VERCEL_GIT_COMMIT_SHA: '0282672abcdef0123456789abcdef0123456789a' }), '0282672');
  assert.equal(buildCommit({}), '');
  assert.equal(buildCommit({ VERCEL_GIT_COMMIT_SHA: '<script>' }), '');
});
