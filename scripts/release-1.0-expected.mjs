// Esperado de cada migração da 1.0 na ORDEM DE PRODUÇÃO: produção depois da 0.2c inteira
// (1 terms_and_account_deletion → 2 sync → 3 venue_night_privacy → 5 terms_gate) → mapa_vivo → map_ready.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildDb, changedKeys, snapshotDb } from './schema-diff.mjs';

const M = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8');
const db = await buildDb({ before: '20261207000100_terms_and_account_deletion.sql' });
for (const f of ['20261207000100_terms_and_account_deletion.sql', '20261207000200_sync_with_production.sql',
  '20261217000100_venue_night_privacy.sql', '20261216000100_terms_gate.sql']) await db.exec(M(f));
mkdirSync(new URL('../supabase/release/1.0/', import.meta.url), { recursive: true });
let prev = await snapshotDb(db);
const out = { objetosDepoisDa02c: Object.keys(prev).length };
for (const [n, f] of [['1', '20261218000100_mapa_vivo.sql'], ['2', '20261219000100_app_events_map_ready.sql'], ['3', '20261219000200_venues_live_perf.sql'], ['4', '20261219000300_app_events_optout.sql']]) {
  await db.exec(M(f));
  const now = await snapshotDb(db);
  const keys = changedKeys(prev, now);
  writeFileSync(new URL(`../supabase/release/1.0/passo-${n}-${f.replace('.sql', '')}.expected.json`, import.meta.url),
    JSON.stringify({ step: n, migration: f, keys, after: Object.fromEntries(keys.map((k) => [k, now[k] ?? null])) }, null, 2) + '\n');
  out[f] = keys.length;
  prev = now;
}
out.objetosFinal = Object.keys(prev).length;
await db.close();
console.log(JSON.stringify(out));
