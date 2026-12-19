// Pré-voo da 1.1 (chaves da 1.1 não se cruzam com as da 1.2): gera o SQL compacto (só leitura) com todas as chaves que a 1.0 toca e o estado esperado de
// produção ANTES da 1.1 (simulado: depois da 0.2c e da 1.0; a 1.2 não toca estas chaves). Uso:
//   node scripts/preflight-1.1.mjs sql            → SQL para rodar em produção
//   node scripts/preflight-1.1.mjs check prod.json → compara a resposta de produção com o esperado (código 0 = igual)
import { readFileSync, readdirSync } from 'node:fs';
import { buildDb, compactSnapshotSql } from './schema-diff.mjs';
const dir = new URL('../supabase/release/1.1/', import.meta.url);
const keys = [...new Set(readdirSync(dir).filter((f) => f.endsWith('.expected.json'))
  .flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')).keys))].sort();
const sql = compactSnapshotSql(keys);
if (process.argv[2] === 'sql') { console.log(sql); process.exit(0); }
const M = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8');
const db = await buildDb({ before: '20261207000100_terms_and_account_deletion.sql' });
for (const f of ['20261207000100_terms_and_account_deletion.sql', '20261207000200_sync_with_production.sql',
  '20261217000100_venue_night_privacy.sql', '20261216000100_terms_gate.sql', '20261218000100_mapa_vivo.sql', '20261219000100_app_events_map_ready.sql', '20261219000200_venues_live_perf.sql', '20261219000300_app_events_optout.sql']) await db.exec(M(f));
const sim = (await db.query(sql)).rows[0].compact;
await db.close();
const prod = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const diff = keys.filter((k) => (sim.codes[k] ?? null) !== (prod.codes[k] ?? null))
  .map((k) => ({ k, esperado: sim.codes[k] ?? null, producao: prod.codes[k] ?? null }));
const out = { chaves: keys.length, objetos: { esperado: sim.n, producao: prod.n }, divergencias: diff,
  existentes: keys.filter((k) => prod.codes[k]).length };
console.log(JSON.stringify(out, null, 1));
process.exit(diff.length === 0 && sim.n === prod.n ? 0 : 1);
