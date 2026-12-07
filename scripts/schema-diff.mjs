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
 * Resultado esperado em produção: {"changed_or_only_in_prod": null, "missing_in_prod": null}.
 * Comparado: tabelas e colunas, RLS, constraints (inclui ON DELETE), índices, triggers, políticas
 * (public e storage), permissões de tabela, e funções de public/private (código sem comentários,
 * SECURITY DEFINER, search_path e quem pode executar). Funções de extensões ficam de fora.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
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

async function localItems() {
  const { PGlite } = await import(pathToFileURL(pgliteEntry).href).catch(() => {
    console.error('PGlite não encontrado. Rode antes: cd supabase/tests && npm ci');
    process.exit(2);
  });
  const db = new PGlite();
  await db.exec(readFileSync(join(root, 'supabase/tests/supabase_shim.sql'), 'utf8'));
  const dir = join(root, 'supabase/migrations');
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(join(dir, f), 'utf8'));
  await db.exec(readFileSync(join(root, 'supabase/seed.sql'), 'utf8'));
  const r = await db.query(`${ITEMS_SQL} select k, left(md5(k), 8) || left(md5(v), 8) as code, v from items order by k`);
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
