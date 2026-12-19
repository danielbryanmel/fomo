// Esperado de cada migração da 1.1 na ORDEM DE PRODUÇÃO: produção depois da 0.2c, da 1.0 e da 1.2 inteiras → ao_vivo → amigos_agora → private_exec_hardening.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildDb, changedKeys, snapshotDb } from './schema-diff.mjs';

const M = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8');
const db = await buildDb({ before: '20261207000100_terms_and_account_deletion.sql' });
for (const f of ['20261207000100_terms_and_account_deletion.sql', '20261207000200_sync_with_production.sql',
  '20261217000100_venue_night_privacy.sql', '20261216000100_terms_gate.sql', '20261218000100_mapa_vivo.sql', '20261219000100_app_events_map_ready.sql', '20261219000200_venues_live_perf.sql', '20261219000300_app_events_optout.sql', '20261221000100_profile_privacy.sql']) await db.exec(M(f));
mkdirSync(new URL('../supabase/release/1.1/', import.meta.url), { recursive: true });
let prev = await snapshotDb(db);
const out = { objetosDepoisDa12: Object.keys(prev).length };
for (const [n, f] of [['1', '20261220000100_ao_vivo.sql'], ['2', '20261220000200_amigos_agora.sql'], ['3', '20261220000300_private_exec_hardening.sql']]) {
  await db.exec(M(f));
  const now = await snapshotDb(db);
  const keys = changedKeys(prev, now);
  writeFileSync(new URL(`../supabase/release/1.1/passo-${n}-${f.replace('.sql', '')}.expected.json`, import.meta.url),
    JSON.stringify({ step: n, migration: f, keys, after: Object.fromEntries(keys.map((k) => [k, now[k] ?? null])) }, null, 2) + '\n');
  out[f] = keys.length;
  prev = now;
}
out.objetosFinal = Object.keys(prev).length;
await db.close();
console.log(JSON.stringify(out));
