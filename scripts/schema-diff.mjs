#!/usr/bin/env node
/**
 * Comparador de schema: migrações do repositório × banco de produção (somente leitura).
 *
 * 1. Monta o banco das migrações num Postgres em memória (PGlite, o mesmo dos testes).
 * 2. Gera um SELECT que, rodado em produção, devolve SÓ as diferenças.
 *    Rode o SQL no SQL Editor do Supabase ou pelo MCP (execute_sql). Ele não altera nada.
 *
 *   cd supabase/tests && npm ci && cd ../..
 *   node scripts/schema-diff.mjs > /tmp/schema-diff.sql     # SQL para rodar em produção
 *   node scripts/schema-diff.mjs --local                     # lista o que o repositório define
 *
 * Antes/depois de UMA migração (nada é aplicado por este script):
 *   node scripts/schema-diff.mjs --expect <arquivo.sql>        # objetos que a migração deve mudar (simulado no PGlite)
 *   node scripts/schema-diff.mjs --snapshot-sql                # SELECT para tirar o retrato de produção (antes e depois)
 *   node scripts/schema-diff.mjs --verify antes.json depois.json <arquivo.sql>
 *     falha (código 4) se mudou algo fora do esperado, se um objeto esperado não ficou igual ao da migração
 *     ou se a migração não mudou nada. Nunca ignora diferença: tudo o que mudou aparece no relatório.
 *
 * Histórico (supabase/migration-history.json liga cada arquivo à versão gravada em produção):
 *   node scripts/schema-diff.mjs --check-manifest              # offline (CI): todo arquivo mapeado, SQL aplicado intacto
 *   node scripts/schema-diff.mjs --history-sql                 # SELECT do histórico de produção
 *   node scripts/schema-diff.mjs --check-history historico.json
 *
 * Resultado esperado em produção: {"changed_or_only_in_prod": null, "missing_in_prod": null}.
 * Comparado: tabelas e colunas, RLS, constraints (inclui ON DELETE), índices, triggers, políticas
 * (public e storage), permissões de tabela, e funções de public/private (código sem comentários,
 * SECURITY DEFINER, search_path e quem pode executar). Funções de extensões ficam de fora.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pgliteEntry = join(root, 'supabase/tests/node_modules/@electric-sql/pglite/dist/index.js');

// Mesma consulta nos dois lados: uma linha por objeto (k = chave legível, v = definição normalizada).
export const ITEMS_SQL = `
with items as (
  select 't:' || c.relname as k, 'rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
  union all
  -- tabelas do schema private (ex.: venue_night_openers, usage_optout): RLS e colunas numa linha só
  select 'tp:' || c.relname, 'rls=' || c.relrowsecurity || '|' || coalesce((select string_agg(a.attname || ':' ||
           format_type(a.atttypid, a.atttypmod) || ':' || a.attnotnull, '|' order by a.attname)
           from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped), '')
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'private' and c.relkind in ('r', 'p')
  union all
  select 'c:' || table_name, string_agg(column_name || ':' || data_type || ':' || is_nullable || ':' ||
           coalesce(regexp_replace(column_default, '\\s+', '', 'g'), ''), '|' order by column_name)
    from information_schema.columns where table_schema = 'public' group by table_name
  union all
  select 'k:' || cl.relname || '.' || co.conname, regexp_replace(pg_get_constraintdef(co.oid), '\\s+', ' ', 'g')
    from pg_constraint co join pg_class cl on cl.oid = co.conrelid join pg_namespace n on n.oid = cl.relnamespace
   where n.nspname = 'public' and co.contype <> 'n' -- NOT NULL vira constraint no PG18 (PGlite); nulidade já vem nas colunas
  union all
  select 'i:' || indexname, regexp_replace(indexdef, '\\s+', ' ', 'g') from pg_indexes where schemaname = 'public'
  union all
  select 'tg:' || c.relname || '.' || t.tgname, p.proname || ':' || t.tgtype
    from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
    join pg_proc p on p.oid = t.tgfoid
   where n.nspname = 'public' and not t.tgisinternal
  union all
  select 'p:' || schemaname || '.' || tablename || '.' || policyname,
         cmd || ':' || array_to_string(roles, ',') || ':' ||
         regexp_replace(coalesce(qual, '') || '|' || coalesce(with_check, ''), '\\s+', '', 'g')
    from pg_policies where schemaname in ('public', 'storage')
  union all
  select 'gc:' || c.relname, string_agg(a.attname || '=' || regexp_replace(a.attacl::text, '/[^,}"]+', '', 'g'), '|' order by a.attname)
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped and a.attacl is not null
   group by c.relname -- permissões POR COLUNA (ex.: profiles na 1.2); as de tabela inteira ficam em g:
  union all
  select 'g:' || table_name, string_agg(grantee || ':' || privilege_type, '|' order by grantee, privilege_type)
    from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon', 'authenticated') group by table_name
  union all
  select 'f:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
         md5(regexp_replace(regexp_replace(p.prosrc, '--[^\\n]*', '', 'g'), '\\s+', '', 'g')) || ':definer=' || p.prosecdef ||
         ':' || coalesce(array_to_string(p.proconfig, ','), '') ||
         ':anon=' || has_function_privilege('anon', p.oid, 'execute') ||
         ':auth=' || has_function_privilege('authenticated', p.oid, 'execute')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prokind = 'f'
     and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
)`;

const migrationsDir = join(root, 'supabase/migrations');
const SNAPSHOT_SELECT = `select k, left(md5(k), 8) || left(md5(v), 8) as code, v from items order by k`;

async function loadPGlite() {
  const { PGlite } = await import(pathToFileURL(pgliteEntry).href).catch(() => {
    console.error('PGlite não encontrado. Rode antes: cd supabase/tests && npm ci');
    process.exit(2);
  });
  return PGlite;
}

export function migrationFiles() {
  return readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
}

/** Banco em memória com o shim do Supabase e as migrações (todas, ou só as anteriores a `before`). */
export async function buildDb({ before } = {}) {
  const PGlite = await loadPGlite();
  const db = new PGlite();
  await db.exec(readFileSync(join(root, 'supabase/tests/supabase_shim.sql'), 'utf8'));
  for (const f of migrationFiles()) {
    if (before && f >= before) break;
    await db.exec(readFileSync(join(migrationsDir, f), 'utf8'));
  }
  return db;
}

/** Retrato do schema: { chave legível -> código (hash da definição) }. */
export async function snapshotDb(db) {
  const r = await db.query(`${ITEMS_SQL} ${SNAPSHOT_SELECT}`);
  return Object.fromEntries(r.rows.map((x) => [x.k, x.code]));
}

/** Chaves cujo código difere entre dois retratos (inclui objeto criado ou removido). */
export function changedKeys(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => a[k] !== b[k]).sort();
}

/** O que a migração muda, simulado no PGlite: { keys, after } (after[k] = código esperado, ausente = removido). */
export async function expectedChanges(file, { db: given } = {}) {
  const name = basename(file);
  const db = given ?? (await buildDb({ before: name }));
  const before = await snapshotDb(db);
  await db.exec(readFileSync(join(migrationsDir, name), 'utf8'));
  const after = await snapshotDb(db);
  if (!given) await db.close();
  const keys = changedKeys(before, after);
  return { keys, after: Object.fromEntries(keys.map((k) => [k, after[k] ?? null])) };
}

/**
 * Compara retratos de produção antes/depois com o esperado. Nada é ignorado:
 * - unexpected: mudou e não estava previsto (alteração não autorizada)
 * - mismatched: previsto, mas ficou diferente do que a migração produz (ou não mudou)
 */
export function verifyChange(before, after, expected) {
  const actual = changedKeys(before, after);
  const exp = new Set(expected.keys);
  const unexpected = actual.filter((k) => !exp.has(k))
    .map((k) => ({ k, before: before[k] ?? null, after: after[k] ?? null }));
  const mismatched = expected.keys.filter((k) => (after[k] ?? null) !== expected.after[k])
    .map((k) => ({ k, before: before[k] ?? null, after: after[k] ?? null, expected: expected.after[k] }));
  const nothingChanged = actual.length === 0;
  return { ok: !unexpected.length && !mismatched.length && !nothingChanged, actual, unexpected, mismatched, nothingChanged };
}

/** Aceita o JSON como veio do SQL Editor/MCP: objeto puro, {snapshot: …} ou [{snapshot: …}]. */
export function unwrap(json, key) {
  let x = json;
  if (Array.isArray(x) && x.length === 1 && x[0] && typeof x[0] === 'object' && key in x[0]) x = x[0];
  if (x && !Array.isArray(x) && typeof x === 'object' && key in x) x = x[key];
  if (typeof x === 'string') x = JSON.parse(x);
  return x;
}

/**
 * Retrato COMPACTO para --verify em produção (poucos bytes em vez do schema inteiro):
 * códigos só das chaves esperadas + hash de TODO o resto. "Resto igual antes e depois" prova que nada fora
 * do escopo mudou; os códigos das chaves esperadas provam que a migração produziu exatamente o previsto.
 */
export function compactSnapshotSql(keys) {
  const lit = (x) => `'${String(x).replace(/'/g, "''")}'`;
  const arr = keys.length ? `array[${keys.map(lit).join(', ')}]::text[]` : `'{}'::text[]`;
  return `-- Somente leitura. Retrato compacto para --verify-compact (rode antes e depois; salve cada resultado).
${ITEMS_SQL.trim()},
  coded as (select k, left(md5(k), 8) || left(md5(v), 8) as code from items),
  watch(k) as (select unnest(${arr}))
select json_build_object(
  'n', (select count(*) from coded),
  'rest', (select md5(coalesce(string_agg(k || '=' || code, '|' order by k), '')) from coded where k not in (select k from watch)),
  'codes', (select coalesce(json_object_agg(w.k, c.code), '{}'::json) from watch w left join coded c on c.k = w.k)
) as compact;`;
}

/** Confere dois retratos compactos contra o esperado ({keys, after}). allowNoop: aceita "nada mudou" (passo 2). */
export function verifyCompact(before, after, expected, { allowNoop = false } = {}) {
  const restChanged = before.rest !== after.rest;
  const changed = expected.keys.filter((k) => (before.codes[k] ?? null) !== (after.codes[k] ?? null));
  const mismatched = expected.keys.filter((k) => (after.codes[k] ?? null) !== expected.after[k])
    .map((k) => ({ k, before: before.codes[k] ?? null, after: after.codes[k] ?? null, expected: expected.after[k] }));
  const nothingChanged = changed.length === 0 && !restChanged;
  const alreadyThere = allowNoop && nothingChanged && mismatched.length === 0;
  const ok = !restChanged && (alreadyThere || (mismatched.length === 0 && !nothingChanged));
  return { ok, restChanged, changed, mismatched, nothingChanged, objects: { before: before.n, after: after.n } };
}

export const sqlChecksum = (text) => createHash('md5').update(text.replace(/\n+$/, '')).digest('hex');
/** O mesmo arquivo pode ter sido aplicado com ou sem a quebra de linha final: aceita as três formas (só o fim muda). */
export const sqlChecksums = (text) => [sqlChecksum(text), createHash('md5').update(text).digest('hex'),
  // o envio pode normalizar linhas em branco no fim para uma só quebra de linha (visto na 1.0, passo 2)
  createHash('md5').update(text.replace(/\n+$/, '') + '\n').digest('hex')];

export function loadManifest() {
  return JSON.parse(readFileSync(join(root, 'supabase/migration-history.json'), 'utf8'));
}

/** Offline: todo arquivo está no mapa, nada sobra no mapa e o SQL já aplicado (sha) não foi editado. */
export function checkManifest(manifest = loadManifest(), files = migrationFiles(), read = (f) => readFileSync(join(migrationsDir, f), 'utf8')) {
  const problems = [];
  for (const f of files) {
    const e = manifest.files[f];
    if (!e) problems.push(`${f}: fora de supabase/migration-history.json (diga se está aplicada ou pendente)`);
    else if (e.sha && !sqlChecksums(read(f)).includes(e.sha)) problems.push(`${f}: SQL diferente do aplicado em produção (migração aplicada não pode ser editada)`);
  }
  for (const f of Object.keys(manifest.files)) if (!files.includes(f)) problems.push(`${f}: está no mapa mas o arquivo não existe`);
  const pending = files.filter((f) => manifest.files[f] && manifest.files[f].prod === null);
  return { ok: !problems.length, problems, pending };
}

/** Produção × mapa: cada versão aplicada é conhecida, cada arquivo aplicado existe lá, pendente não está lá. */
export function checkHistory(history, manifest = loadManifest(), read = (f) => readFileSync(join(migrationsDir, f), 'utf8')) {
  const problems = [];
  const prod = new Map(history.map((h) => [String(h.version), h]));
  const mapped = new Map();
  for (const [f, e] of Object.entries(manifest.files)) if (e.prod) mapped.set(e.prod, [...(mapped.get(e.prod) ?? []), f]);
  for (const v of prod.keys())
    if (!mapped.has(v) && !(v in (manifest.prodOnly ?? {}))) problems.push(`produção tem ${v} (${prod.get(v).name}) sem arquivo no mapa`);
  for (const [v, fs] of mapped) if (!prod.has(v)) problems.push(`${fs.join(', ')}: marcada como aplicada (${v}), mas não está em produção`);
  for (const v of Object.keys(manifest.prodOnly ?? {})) if (!prod.has(v)) problems.push(`prodOnly ${v} não está em produção`);
  for (const [f, e] of Object.entries(manifest.files)) {
    if (e.sha && prod.has(e.prod) && prod.get(e.prod).md5 && prod.get(e.prod).md5 !== e.sha)
      problems.push(`${f}: SQL em produção (${prod.get(e.prod).md5}) diferente do registrado (${e.sha})`);
    if (e.sha && !sqlChecksums(read(f)).includes(e.sha)) problems.push(`${f}: arquivo editado depois de aplicado`);
  }
  const pending = Object.entries(manifest.files).filter(([, e]) => e.prod === null).map(([f]) => f).sort();
  return { ok: !problems.length, problems, pending, applied: mapped.size, prodVersions: prod.size };
}

async function localItems() {
  const db = await buildDb();
  await db.exec(readFileSync(join(root, 'supabase/seed.sql'), 'utf8'));
  const r = await db.query(`${ITEMS_SQL} ${SNAPSHOT_SELECT}`);
  await db.close();
  return r.rows;
}

function checkUniqueVersions() {
  const seen = new Map();
  for (const f of readdirSync(join(root, 'supabase/migrations'))) {
    const v = f.split('_')[0];
    if (seen.has(v)) {
      console.error(`Versão de migração repetida: ${v} (${seen.get(v)} e ${f})`);
      process.exit(3);
    }
    seen.set(v, f);
  }
}

// só roda quando chamado direto (pode ser importado para reaproveitar ITEMS_SQL)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkUniqueVersions();
  const arg = (flag, n = 1) => { const i = process.argv.indexOf(flag); return i > -1 ? process.argv.slice(i + 1, i + 1 + n) : null; };
  const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
  const done = (text, code = 0) => { process.stdout.write(text + '\n'); process.exit(code); };

  if (process.argv.includes('--check-manifest')) {
    const r = checkManifest();
    done(r.ok ? `ok: ${migrationFiles().length} migrações mapeadas; pendentes: ${r.pending.join(', ') || 'nenhuma'}`
              : `PROBLEMAS NO MAPA DE MIGRAÇÕES:\n- ${r.problems.join('\n- ')}`, r.ok ? 0 : 3);
  }
  if (process.argv.includes('--history-sql')) {
    done(`-- Somente leitura. Histórico de migrações de produção para --check-history.
select json_agg(json_build_object('version', version, 'name', name,
  'md5', md5(coalesce(array_to_string(statements, E'\\n'), ''))) order by version) as history
from supabase_migrations.schema_migrations;`);
  }
  if (arg('--check-history')) {
    const r = checkHistory(unwrap(readJson(arg('--check-history')[0]), 'history'));
    done(JSON.stringify(r, null, 2), r.ok ? 0 : 3);
  }
  if (arg('--compact-sql')) {
    // --compact-sql <esperado.json>: SQL de leitura com o retrato compacto das chaves daquele passo
    done(compactSnapshotSql(unwrap(readJson(arg('--compact-sql')[0]), 'expected').keys));
  }
  if (arg('--verify-compact', 3)) {
    const [b, a, f] = arg('--verify-compact', 3);
    const expected = unwrap(readJson(f), 'expected');
    const r = verifyCompact(unwrap(readJson(b), 'compact'), unwrap(readJson(a), 'compact'), expected, { allowNoop: process.argv.includes('--allow-noop') });
    done(JSON.stringify({ migration: expected.migration ?? basename(f), expected: expected.keys.length, ...r }, null, 2), r.ok ? 0 : 4);
  }
  if (process.argv.includes('--snapshot-sql')) {
    done(`-- Somente leitura. Retrato do schema para --verify (rode antes e depois da migração e salve cada resultado).
${ITEMS_SQL.trim()}
select json_object_agg(k, left(md5(k), 8) || left(md5(v), 8) order by k) as snapshot from items;`);
  }
  if (arg('--expect')) {
    const e = await expectedChanges(arg('--expect')[0]);
    done(JSON.stringify(e, null, 2));
  }
  if (arg('--verify', 3)) {
    const [b, a, f] = arg('--verify', 3);
    if (!f) done('uso: --verify antes.json depois.json <arquivo.sql>', 2);
    // <arquivo>.sql → simula a migração na ordem dos arquivos; <arquivo>.json → esperado já calculado
    // (ex.: supabase/release/0.2c/*.expected.json, gerados na ordem real de aplicação em produção)
    const expected = f.endsWith('.json') ? unwrap(readJson(f), 'expected') : await expectedChanges(f);
    const r = verifyChange(unwrap(readJson(b), 'snapshot'), unwrap(readJson(a), 'snapshot'), expected);
    // --allow-noop: migração que só confirma um estado que produção já tem (ex.: sync_with_production)
    if (process.argv.includes('--allow-noop') && r.nothingChanged && !r.unexpected.length && !r.mismatched.length) r.ok = true;
    done(JSON.stringify({ migration: basename(f), expected: expected.keys, ...r }, null, 2), r.ok ? 0 : 4);
  }

  const items = await localItems();
  const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const dec = process.argv.indexOf('--decode');
  let out;

  if (process.argv.includes('--local')) {
    out = items.map((it) => `${it.k} = ${it.v}`).join('\n');
  } else if (dec > -1) {
    // --decode c1,c2: traduz códigos devolvidos pela versão --compact para os objetos locais
    const want = new Set((process.argv[dec + 1] ?? '').split(','));
    out = items.filter((x) => want.has(x.code)).map((it) => `${it.k} = ${it.v}`).join('\n');
  } else if (process.argv.includes('--compact')) {
    // SQL menor (só códigos); "missing_in_prod_codes" volta como códigos para usar com --decode
    out = `${ITEMS_SQL.trim()},
  prod as (select k, left(md5(k), 8) || left(md5(v), 8) as code, v from items),
  repo(code) as (select unnest(array[${items.map((it) => lit(it.code)).join(',')}]))
  select json_build_object(
    'changed_or_only_in_prod', (select json_agg(json_build_object('k', k, 'v', left(v, 500)) order by k) from prod where code not in (select code from repo)),
    'missing_in_prod_codes', (select json_agg(code) from repo where code not in (select code from prod))
  ) as diff;`;
  } else {
    const values = items.map((it) => `(${lit(it.code)}, ${lit(it.k)})`).join(',\n  ');
    out = `-- Gerado por scripts/schema-diff.mjs em ${new Date().toISOString()} (${items.length} objetos).
  -- Somente leitura. Rode em produção; vazio = schema igual ao das migrações.
  ${ITEMS_SQL.trim()},
  prod as (select k, left(md5(k), 8) || left(md5(v), 8) as code, v from items),
  repo(code, k) as (values
    ${values}
  )
  select json_build_object(
    'changed_or_only_in_prod', (select json_agg(json_build_object('k', k, 'v', left(v, 500)) order by k)
                                from prod where code not in (select code from repo)),
    'missing_in_prod', (select json_agg(k order by k) from repo
                        where code not in (select code from prod) and k not in (select k from prod))
  ) as diff;`;
  }
  // escreve tudo antes de sair (process.exit logo após console.log corta a saída em pipe)
  process.stdout.write(out + '\n');
}
