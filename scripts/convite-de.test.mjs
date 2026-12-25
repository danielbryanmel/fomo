// node --test scripts/convite-de.test.mjs
// Convite: "@fulano te chamou" só quando o @ existe de verdade (antes era texto livre do link — dava para falar em
// nome de qualquer um na prévia do WhatsApp e na tela do convite).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const EV = '11111111-2222-4333-8444-555555555555';

async function preview(de, perfis) {
  process.env.VERCEL_ENV = 'preview'; // usa o fomo-dev, nunca produção (e aqui nem há rede: fetch é simulado)
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    const u = new URL(String(url));
    if (u.pathname.endsWith('/profiles')) {
      const name = (u.searchParams.get('username') ?? '').replace(/^eq\./, '');
      return { ok: true, json: async () => perfis.filter((p) => p === name).map((username) => ({ username })) };
    }
    return { ok: true, json: async () => [{ title: 'Baile da Lua', venue_name: 'Galpão 33', starts_at: '2026-12-26T23:00:00Z', is_demo: false }] };
  };
  const require = createRequire(import.meta.url);
  delete require.cache[require.resolve('../api/og.js')];
  const handler = require('../api/og.js');
  let html = '';
  await handler({ query: { type: 'invite', id: EV, de }, headers: { host: 'fomo.test' } },
    { setHeader() {}, status() { return this; }, send(b) { html = b; }, end(b) { html = b ?? html; } });
  return { html, calls };
}

test('@ que existe: aparece como está no banco', async () => {
  const { html } = await preview('Lia.Noturna', ['lia.noturna']);
  assert.match(html, /<title>@lia\.noturna te chamou: Baile da Lua<\/title>/);
  assert.match(html, /\/convite\/11111111-2222-4333-8444-555555555555\?de=lia\.noturna/);
});

test('@ que não existe: convite neutro, sem nome', async () => {
  const { html } = await preview('richard', ['lia.noturna']);
  assert.match(html, /<title>Bora\? Baile da Lua<\/title>/);
  assert.doesNotMatch(html, /richard/);
});

test('"_" não vira curinga (consulta exata) e lixo nem é consultado', async () => {
  const a = await preview('lia_noturna', ['lia.noturna']);
  assert.doesNotMatch(a.html, /te chamou/);
  assert.ok(a.calls.some((c) => c.includes('username=eq.lia_noturna')), 'consulta por igualdade');
  const b = await preview('<script>', ['lia.noturna']);
  assert.ok(!b.calls.some((c) => c.includes('/profiles')), 'parâmetro inválido nem chega ao banco');
});

test('a tela do convite usa o @ conferido, não o do link', () => {
  const s = read('src/app/convite/[id].tsx');
  assert.match(s, /repositories\.profiles\.canonicalUsername\(asked\)/);
  assert.match(s, /const inviter = verified\.data \?\? null;/);
  const sb = read('src/repositories/supabase/index.ts');
  assert.match(sb, /select\('username'\)\.eq\('username', u\)\.eq\('is_demo', false\)/);
});
