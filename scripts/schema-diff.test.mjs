import { createHash } from 'node:crypto';
// Testes do comparador antes/depois e do mapa de migrações.
// Rodar: cd supabase/tests && npm ci && cd ../.. && node --test scripts/schema-diff.test.mjs
// Simula "produção" no PGlite: retrato antes, aplica a migração (às vezes com algo a mais), retrato depois.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import {
  buildDb, checkHistory, checkManifest, expectedChanges, loadManifest, migrationFiles, snapshotDb, sqlChecksum, unwrap, verifyChange,
} from './schema-diff.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const M1 = '20261207000050_terms_consent_private.sql';
const M2 = '20261207000100_terms_and_account_deletion.sql';
const sql = (f) => readFileSync(join(root, 'supabase/migrations', f), 'utf8');

let base; // banco no estado anterior à M1
let expected;
const open = [];

before(async () => {
  base = await buildDb({ before: M1 });
  const probe = await base.clone();
  expected = await expectedChanges(M1, { db: probe });
  await probe.close();
});
after(async () => { for (const db of [base, ...open]) await db.close(); });

/** "Produção" simulada: aplica a migração e, depois, o que mais for passado (alteração extra). */
async function run({ migration = sql(M1), extra = '' } = {}) {
  const db = await base.clone();
  open.push(db);
  const b = await snapshotDb(db);
  if (migration) await db.exec(migration);
  if (extra) await db.exec(extra);
  const a = await snapshotDb(db);
  return verifyChange(b, a, expected);
}

test('esperado da migração 1: só as colunas e o check em user_prefs', () => {
  assert.deepEqual(expected.keys, ['c:user_prefs', 'k:user_prefs.user_prefs_terms_version_check']);
});

test('esperado da migração 2: exatamente os 8 objetos que faltam em produção', async () => {
  const db = await buildDb({ before: M2 });
  const e = await expectedChanges(M2, { db });
  await db.close();
  assert.deepEqual(e.keys, [
    'c:events', 'f:public.accept_terms(p_version text)', 'f:public.delete_my_account()', 'f:public.my_preferences()',
    'k:events.events_created_by_fkey', 'k:events.events_moderated_by_fkey', 'k:reports.reports_handled_by_fkey',
    'k:user_xp_transactions.user_xp_transactions_reviewed_by_fkey',
  ]);
});

test('aplicação limpa passa', async () => {
  const r = await run();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.actual, expected.keys);
});

test('reaplicar (idempotente) sobre o estado já migrado não esconde nada: acusa que nada mudou', async () => {
  const db = await base.clone();
  open.push(db);
  await db.exec(sql(M1));
  const b = await snapshotDb(db);
  await db.exec(sql(M1));
  const r = verifyChange(b, await snapshotDb(db), expected);
  assert.equal(r.ok, false);
  assert.equal(r.nothingChanged, true);
});

test('detecta GRANT não autorizado na própria tabela', async () => {
  const r = await run({ extra: 'grant select on public.user_prefs to anon;' });
  assert.equal(r.ok, false);
  assert.deepEqual(r.unexpected.map((x) => x.k), ['g:user_prefs']);
});

test('detecta função alterada fora do escopo', async () => {
  const r = await run({
    extra: `create or replace function public.my_preferences() returns jsonb language sql stable security definer
            set search_path = public as $$ select to_jsonb(up) from user_prefs up where up.user_id = auth.uid() $$;`,
  });
  assert.equal(r.ok, false);
  assert.deepEqual(r.unexpected.map((x) => x.k), ['f:public.my_preferences()']);
});

test('detecta política e índice criados/removidos em outras tabelas', async () => {
  const r = await run({
    extra: `create policy vaza on public.user_prefs for select to authenticated using (true);
            drop index public.follows_followee_idx;
            create index extra_idx on public.profiles (created_at);`,
  });
  assert.equal(r.ok, false);
  const keys = r.unexpected.map((x) => x.k);
  assert.ok(keys.includes('p:public.user_prefs.vaza'), keys.join());
  assert.ok(keys.includes('i:extra_idx'), keys.join());
  assert.ok(keys.includes('i:follows_followee_idx'), keys.join());
});

test('detecta migração aplicada pela metade', async () => {
  const r = await run({
    migration: `alter table public.user_prefs add column terms_accepted_at timestamptz;
                alter table public.user_prefs add column terms_version text;`,
  });
  assert.equal(r.ok, false);
  assert.deepEqual(r.mismatched.map((x) => x.k), ['k:user_prefs.user_prefs_terms_version_check']);
});

test('detecta objeto esperado com definição diferente (limite 50 em vez de 20)', async () => {
  const r = await run({ migration: sql(M1).replace('between 1 and 20', 'between 1 and 50') });
  assert.equal(r.ok, false);
  assert.deepEqual(r.mismatched.map((x) => x.k), ['k:user_prefs.user_prefs_terms_version_check']);
});

test('detecta migração que não rodou', async () => {
  const r = await run({ migration: '' });
  assert.equal(r.ok, false);
  assert.equal(r.nothingChanged, true);
  assert.equal(r.mismatched.length, 2);
});

test('lê o JSON como o MCP devolve', () => {
  assert.deepEqual(unwrap([{ snapshot: { a: '1' } }], 'snapshot'), { a: '1' });
  assert.deepEqual(unwrap({ snapshot: '{"a":"1"}' }, 'snapshot'), { a: '1' });
  assert.deepEqual(unwrap({ a: '1' }, 'snapshot'), { a: '1' });
});

test('mapa: repositório atual está completo e o SQL aplicado da M1 está intacto', () => {
  const r = checkManifest();
  assert.equal(r.ok, true, r.problems.join('\n'));
  // pendentes = o que ainda não foi aplicado em produção (atualizar a cada passo aplicado)
  assert.deepEqual(r.pending, ['20261220000100_ao_vivo.sql', '20261220000200_amigos_agora.sql', '20261220000300_private_exec_hardening.sql', '20261225000100_saved_venues.sql', '20261227000100_app_events_share.sql', '20261228000100_seguranca_r7.sql', '20261229000100_push_nativo.sql']); // 1.0 em 19/12 e 1.2 em 23/12 já aplicadas; R4, eventos RC, segurança R7 e push nativo R8 preparados, não aplicados
  assert.equal(loadManifest().files[M2].prod !== null, true, 'M2 aplicada em produção em 19/12');
  assert.equal(sqlChecksum(sql(M1)), loadManifest().files[M1].sha);
});

test('mapa: acusa migração aplicada editada, arquivo novo sem registro e registro sem arquivo', () => {
  const m = loadManifest();
  const files = migrationFiles();
  const edited = checkManifest(m, files, (f) => (f === M1 ? sql(f) + '\nselect 1;' : sql(f)));
  assert.match(edited.problems.join(), /SQL diferente do aplicado/);
  const added = checkManifest(m, [...files, '20261208000100_nova.sql'], (f) => (f.includes('nova') ? '' : sql(f)));
  assert.match(added.problems.join(), /20261208000100_nova\.sql: fora/);
  const gone = checkManifest(m, files.filter((f) => f !== M1), sql);
  assert.match(gone.problems.join(), /arquivo não existe/);
});

test('histórico: confere produção e acusa versão desconhecida, aplicada que sumiu e SQL diferente', () => {
  const m = loadManifest();
  const hist = [
    ...new Set(Object.values(m.files).map((e) => e.prod).filter(Boolean)),
    ...Object.keys(m.prodOnly),
  ].map((version) => ({ version, name: 'x', md5: Object.values(m.files).find((e) => e.prod === version)?.sha ?? 'y' }));
  assert.equal(checkHistory(hist, m, sql).ok, true);
  assert.match(checkHistory([...hist, { version: '20261208000000', name: 'manual' }], m, sql).problems.join(), /sem arquivo no mapa/);
  assert.match(checkHistory(hist.filter((h) => h.version !== m.files[M1].prod), m, sql).problems.join(), /não está em produção/);
  const tampered = hist.map((h) => (h.version === m.files[M1].prod ? { ...h, md5: 'zzz' } : h));
  assert.match(checkHistory(tampered, m, sql).problems.join(), /diferente do registrado/);
  // pendente aplicada "por fora" sem atualizar o mapa aparece como versão desconhecida
  assert.equal(checkHistory([...hist, { version: '20261207999999', name: 'terms_and_account_deletion' }], m, sql).ok, false);
});

test('verify compacto: aprova o passo certo, barra mudança fora do escopo e aceita no-op só com --allow-noop', async () => {
  const { compactSnapshotSql, verifyCompact, expectedChanges, buildDb } = await import('./schema-diff.mjs');
  const f = '20261207000100_terms_and_account_deletion.sql';
  const exp = await expectedChanges(f);
  const sql = compactSnapshotSql(exp.keys);
  const snap = async (db) => (await db.query(sql)).rows[0].compact;
  const db = await buildDb({ before: f });
  const antes = await snap(db);
  await db.exec(readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8'));
  const depois = await snap(db);
  assert.equal(verifyCompact(antes, depois, exp).ok, true);
  assert.equal(verifyCompact(antes, antes, exp).ok, false, 'nada mudou não pode passar');
  assert.equal(verifyCompact(depois, depois, exp, { allowNoop: true }).ok, true, 'já aplicado + allow-noop');
  await db.exec('create table public.intrusa (id int)');
  const mexida = await snap(db);
  const r = verifyCompact(antes, mexida, exp);
  assert.equal(r.ok, false);
  assert.equal(r.restChanged, true, 'mudança fora do escopo tem que aparecer');
  await db.close();
});

test('checksum aceita o arquivo com ou sem a quebra de linha final (como foi enviado ao apply_migration)', async () => {
  const { sqlChecksums } = await import('./schema-diff.mjs');
  const [a, b] = sqlChecksums('select 1;\n');
  assert.equal(a, sqlChecksums('select 1;')[0]);
  assert.notEqual(a, b);
  assert.ok(sqlChecksums('select 1;\n').includes(b));
  // linhas em branco extras no fim do arquivo, enviadas como uma só quebra (1.0, passo 2)
  assert.ok(sqlChecksums('select 1;\n\n').includes(createHash('md5').update('select 1;\n').digest('hex')));
});

