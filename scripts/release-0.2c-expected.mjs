// Gera o "esperado" de cada passo da 0.2c NA ORDEM DE PRODUÇÃO (diferente da ordem dos arquivos):
// 1 terms_and_account_deletion → 2 sync_with_production → 3 venue_night_privacy → (app) → 4 terms_gate
import { readFileSync, writeFileSync } from 'node:fs';
import { buildDb, changedKeys, snapshotDb } from './schema-diff.mjs';

const M = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8');
const steps = [
  ['1', '20261207000100_terms_and_account_deletion.sql'],
  ['2', '20261207000200_sync_with_production.sql'],
  ['3', '20261217000100_venue_night_privacy.sql'],
  ['5', '20261216000100_terms_gate.sql'],
];
const db = await buildDb({ before: '20261207000100_terms_and_account_deletion.sql' }); // = produção hoje (até a migração 1)
const out = {};
let prev = await snapshotDb(db);
for (const [n, f] of steps) {
  await db.exec(M(f));
  const now = await snapshotDb(db);
  const keys = changedKeys(prev, now);
  const expected = { step: n, migration: f, keys, after: Object.fromEntries(keys.map((k) => [k, now[k] ?? null])) };
  writeFileSync(new URL(`../supabase/release/0.2c/passo-${n}-${f.replace('.sql', '')}.expected.json`, import.meta.url), JSON.stringify(expected, null, 2) + '\n');
  out[n] = keys;
  prev = now;
}
const fp = await db.query(`select count(*)::int n from (select 1) x`);
await db.close();
console.log(JSON.stringify(out, null, 1));
void fp;
