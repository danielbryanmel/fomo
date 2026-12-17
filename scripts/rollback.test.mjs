// node --test scripts/rollback.test.mjs — cada rollback devolve o schema exatamente ao estado anterior à migração.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildDb, changedKeys, snapshotDb } from './schema-diff.mjs';

const mig = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8');
const rb = (f) => readFileSync(new URL(`../supabase/rollback/${f.replace('.sql', '.rollback.sql')}`, import.meta.url), 'utf8');

for (const f of ['20261207000100_terms_and_account_deletion.sql', '20261216000100_terms_gate.sql']) {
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
