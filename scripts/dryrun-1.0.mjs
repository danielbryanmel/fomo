// Ensaio da publicação da 1.0 no PGlite, com o MESMO procedimento de produção: para cada passo, retrato compacto
// antes → arquivo original → retrato depois → verifyCompact. Depois, rollbacks em ordem inversa até o estado inicial.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildDb, compactSnapshotSql, verifyCompact } from './schema-diff.mjs';
const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const md5 = (s) => createHash('md5').update(s).digest('hex');
const db = await buildDb({ before: '20261207000100_terms_and_account_deletion.sql' });
for (const f of ['20261207000100_terms_and_account_deletion.sql', '20261207000200_sync_with_production.sql',
  '20261217000100_venue_night_privacy.sql', '20261216000100_terms_gate.sql']) await db.exec(rd(`../supabase/migrations/${f}`));
const steps = readdirSync(new URL('../supabase/release/1.0/', import.meta.url)).filter((f) => f.endsWith('.expected.json')).sort()
  .map((f) => JSON.parse(rd(`../supabase/release/1.0/${f}`)));
const snap = async (keys) => (await db.query(compactSnapshotSql(keys))).rows[0].compact;
const allKeys = [...new Set(steps.flatMap((s) => s.keys))];
const inicio = await snap(allKeys);
const log = [];
for (const s of steps) {
  const sql = rd(`../supabase/migrations/${s.migration}`);
  const a = await snap(s.keys); await db.exec(sql); const b = await snap(s.keys);
  const v = verifyCompact(a, b, s);
  log.push({ passo: s.step, arquivo: s.migration, md5: md5(sql), objetos: `${a.n}→${b.n}`, ok: v.ok, divergencias: v.mismatched.length });
  if (!v.ok) { console.log(JSON.stringify({ log, falha: v }, null, 1)); process.exit(1); }
}
// dados: tags
const tags = rd('../supabase/data/venue-tags-1.0.sql');
log.push({ passo: '5 (dados)', arquivo: 'venue-tags-1.0.sql', md5: md5(tags), nota: 'conferido no fomo-dev (16 lugares); no PGlite não há os 69 lugares' });
for (const s of [...steps].reverse()) await db.exec(rd(`../supabase/rollback/${s.migration.replace('.sql', '.rollback.sql')}`));
const fim = await snap(allKeys);
log.push({ rollback: '4→3→2→1', voltaAoInicio: fim.n === inicio.n && fim.rest === inicio.rest && Object.keys(inicio.codes).every((k) => (fim.codes[k] ?? null) === (inicio.codes[k] ?? null)) });
await db.close();
console.log(JSON.stringify(log, null, 1));
process.exit(log.at(-1).voltaAoInicio ? 0 : 1);
