// node --test scripts/rollback.test.mjs — cada rollback devolve o schema exatamente ao estado anterior à migração.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildDb, changedKeys, snapshotDb } from './schema-diff.mjs';

const mig = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8');
const rb = (f) => readFileSync(new URL(`../supabase/rollback/${f.replace('.sql', '.rollback.sql')}`, import.meta.url), 'utf8');

for (const f of ['20261207000100_terms_and_account_deletion.sql', '20261216000100_terms_gate.sql', '20261218000100_mapa_vivo.sql', '20261219000100_app_events_map_ready.sql', '20261219000200_venues_live_perf.sql', '20261219000300_app_events_optout.sql', '20261220000100_ao_vivo.sql', '20261220000200_amigos_agora.sql', '20261220000300_private_exec_hardening.sql', '20261221000100_profile_privacy.sql', '20261224000100_base_places.sql', '20261225000100_saved_venues.sql', '20261226000100_base_places_revisao.sql', '20261227000100_app_events_share.sql', '20261228000100_seguranca_r7.sql', '20261229000100_push_nativo.sql']) {
  test(`rollback de ${f} volta ao estado anterior`, async () => {
    const db = await buildDb({ before: f });
    const antes = await snapshotDb(db);
    await db.exec(mig(f));
    assert.ok(changedKeys(antes, await snapshotDb(db)).length > 0, 'a migração deveria mudar algo');
    await db.exec(rb(f));
    const diff = changedKeys(antes, await snapshotDb(db));
    await db.close();
    assert.deepEqual(diff, [], `sobrou diferença: ${diff.join(', ')}`);
  });
}

const PRIV = '20261217000100_venue_night_privacy.sql';
const GATE = '20261216000100_terms_gate.sql';

test(`rollback de ${PRIV} volta ao estado anterior (depois da terms_gate)`, async () => {
  const db = await buildDb({ before: PRIV });
  const antes = await snapshotDb(db);
  await db.exec(mig(PRIV));
  assert.ok(changedKeys(antes, await snapshotDb(db)).length > 0);
  await db.exec(rb(PRIV));
  const diff = changedKeys(antes, await snapshotDb(db));
  await db.close();
  assert.deepEqual(diff, [], `sobrou diferença: ${diff.join(', ')}`);
});

test(`${PRIV} também funciona ANTES da terms_gate (e a terms_gate continua aplicando depois)`, async () => {
  const db = await buildDb({ before: GATE });
  const antes = await snapshotDb(db);
  await db.exec(mig(PRIV));
  const src = (await db.query(`select prosrc from pg_proc where oid = 'public.open_venue_night(uuid)'::regprocedure`)).rows[0].prosrc;
  assert.match(src, /venue_night_openers/, 'public.open_venue_night deveria ser a versão nova');
  await db.exec(mig(GATE));
  const impl = (await db.query(`select prosrc from pg_proc where oid = 'private.open_venue_night__impl(uuid)'::regprocedure`)).rows[0].prosrc;
  assert.match(impl, /venue_night_openers/, 'a terms_gate deveria mover a versão nova para private');
  await db.close();
  // e o rollback nessa ordem também volta exatamente
  const db2 = await buildDb({ before: GATE });
  await db2.exec(mig(PRIV));
  await db2.exec(rb(PRIV));
  const diff = changedKeys(antes, await snapshotDb(db2));
  await db2.close();
  assert.deepEqual(diff, [], `sobrou diferença: ${diff.join(', ')}`);
});

test(`${PRIV} preserva os dados antigos no privado e o rollback devolve os mesmos valores`, async () => {
  const db = await buildDb({ before: PRIV });
  const U = '00000000-0000-0000-0000-0000000000f1', M = '00000000-0000-0000-0000-0000000000f2';
  await db.exec(`insert into auth.users (id, email) values ('${U}', 'u@x'), ('${M}', 'm@x')`);
  for (const [id, un] of [[U, 'uu_u'], [M, 'mm_m']]) {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${id}', false);`);
    await db.query(`select claim_profile($1, $1)`, [un]);
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
  const cat = (await db.query(`insert into event_categories (slug, name, sort_order) values ('festas', 'Festas', 1) returning id`)).rows[0].id;
  const ev = (await db.query(`insert into events (title, category_id, status, starts_at, latitude, longitude, created_by, opened_by, moderated_by, moderated_at)
    values ('Noite antiga', $1, 'ended', now() - interval '2 days', -23.5, -46.6, $2, $3, $2, now()) returning id`, [cat, M, U])).rows[0].id;
  await db.exec(mig(PRIV));
  const depois = (await db.query(`select created_by, moderated_by from events where id = $1`, [ev])).rows[0];
  const priv = (await db.query(`select user_id, orig_created_by, orig_moderated_by from private.venue_night_openers where event_id = $1`, [ev])).rows[0];
  assert.deepEqual(depois, { created_by: null, moderated_by: null });
  assert.deepEqual(priv, { user_id: U, orig_created_by: M, orig_moderated_by: M });
  await db.exec(mig(PRIV)); // reaplicar não muda nada
  assert.equal((await db.query(`select count(*)::int n from private.venue_night_openers`)).rows[0].n, 1);
  await db.exec(rb(PRIV));
  const volta = (await db.query(`select created_by, opened_by, moderated_by from events where id = $1`, [ev])).rows[0];
  await db.close();
  assert.deepEqual(volta, { created_by: M, opened_by: U, moderated_by: M });
});
