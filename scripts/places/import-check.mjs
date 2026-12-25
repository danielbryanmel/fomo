// B3 · Prova de importação num banco DESCARTÁVEL (PGlite, ou PostgreSQL real se DATABASE_URL estiver definido).
// Sobe o schema real (shim do Supabase + todas as migrações + os 69 lugares curados dos seeds) e:
//   1. aplica o importar.sql; 2. aplica de novo (idempotência); 3. aprova 1 lugar como moderador;
//   4. aplica de novo e confere que a decisão humana ficou; 5. confere que public.venues não mudou.
// Uso: node scripts/places/import-check.mjs saida/importar.sql [revisao.sql]   → imprime um JSON com as contagens.
// Nunca aponte DATABASE_URL para fomo-dev ou produção: o script cria papéis e aplica migrações.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase');
const url = process.env.DATABASE_URL;
if (url && /supabase\.(co|com)|pooler/.test(url)) { console.error('recusado: DATABASE_URL parece um banco do Supabase'); process.exit(2); }
const { createRequire } = await import('node:module');
const req = createRequire(join(root, 'tests', 'package.json'));
let db;
if (url) {
  const pg = req('pg');
  const c = new pg.Client({ connectionString: url }); await c.connect();
  db = { exec: (s) => c.query(s), query: (s, p) => c.query(s, p), close: () => c.end() };
} else {
  const { PGlite } = await import(req.resolve('@electric-sql/pglite'));
  db = new PGlite();
}
await db.exec(readFileSync(join(root, 'tests', 'supabase_shim.sql'), 'utf8'));
for (const f of readdirSync(join(root, 'migrations')).sort()) await db.exec(readFileSync(join(root, 'migrations', f), 'utf8'));
for (const f of ['venues_sp.sql', 'venues_sp_2.sql', 'venues_sp_3.sql']) await db.exec(readFileSync(join(root, f), 'utf8'));
const sql = readFileSync(process.argv[2], 'utf8');
const snap = async () => (await db.query(`select
  (select count(*) from private.base_places)::int lugares,
  (select count(*) from private.base_place_sources)::int fontes,
  (select count(*) from private.place_import_batches)::int lotes,
  (select count(*) from public.venues)::int curados,
  (select md5(string_agg(id::text || name || kind, ',' order by id)) from public.venues) curados_hash,
  (select jsonb_object_agg(status, n) from (select status, count(*) n from private.base_places group by 1) x) estado`)).rows[0];
const t0 = Date.now();
await db.exec(sql); const s1 = await snap(); const t1 = Date.now();
await db.exec(sql); const s2 = await snap(); const t2 = Date.now();
const alvo = (await db.query("select id from private.base_places where status = 'candidate' order by id limit 1")).rows[0]?.id;
if (alvo) await db.query("update private.base_places set status = 'approved', reviewed_at = now(), review_note = 'teste de idempotência' where id = $1", [alvo]);
await db.exec(sql);
const depois = alvo ? (await db.query('select status from private.base_places where id = $1', [alvo])).rows[0].status : null;
const s3 = await snap();
// revisão humana (opcional): aplica duas vezes, reimporta e confere que as decisões ficaram
let revisao = null;
if (process.argv[3]) {
  const rsql = readFileSync(process.argv[3], 'utf8');
  await db.exec(rsql); const r1 = await snap(); await db.exec(rsql); await db.exec(sql); const r2 = await snap();
  revisao = { depois_da_revisao: r1.estado, depois_de_reimportar: r2.estado, decisoes_preservadas: JSON.stringify(r1.estado) === JSON.stringify(r2.estado) };
}
const iguais = (a, b) => a.lugares === b.lugares && a.fontes === b.fontes && a.lotes === b.lotes;
const out = {
  banco: url ? 'PostgreSQL real' : 'PGlite', versao: (await db.query('select version() v')).rows[0].v.split(' ').slice(0, 2).join(' '),
  primeira: s1, segunda: s2, idempotente: iguais(s1, s2) && iguais(s2, s3),
  decisao_humana_preservada: alvo ? depois === 'approved' : null, curados_intocados: s1.curados_hash === s3.curados_hash,
  ms_primeira: t1 - t0, ms_segunda: t2 - t1, revisao,
};
console.log(JSON.stringify(out, null, 1));
await db.close?.();
process.exit(out.idempotente && out.curados_intocados && out.decisao_humana_preservada !== false && revisao?.decisoes_preservadas !== false ? 0 : 1);
