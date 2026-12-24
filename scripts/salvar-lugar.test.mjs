// node --test scripts/salvar-lugar.test.mjs
// R4 · Salvar lugar: migração preparada (não aplicada) e app que não quebra sem ela.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const mig = read('supabase/migrations/20261225000100_saved_venues.sql');
const hist = JSON.parse(read('supabase/migration-history.json'));

test('migração: tabela privada com RLS, só a própria pessoa, só lugar ativo, limite por pessoa', () => {
  assert.match(mig, /create table public\.saved_venues/);
  assert.match(mig, /enable row level security/);
  assert.match(mig, /using \(user_id = \(select auth\.uid\(\)\)\)/);
  assert.match(mig, /v\.is_active/);
  assert.match(mig, /revoke all on public\.saved_venues from anon/);
  assert.match(mig, /saved_venues_limit/);
});

test('migração registrada como PENDENTE (não aplicada em produção) e com rollback', () => {
  assert.deepEqual(hist.files['20261225000100_saved_venues.sql'], { prod: null });
  assert.match(read('supabase/rollback/20261225000100_saved_venues.rollback.sql'), /drop table if exists public\.saved_venues/);
});

test('app: sem a tabela, o recurso some (null), em vez de mostrar erro', () => {
  const repo = read('src/repositories/supabase/venues.ts');
  assert.match(repo, /saved_venues\|42P01\|PGRST205/);
  assert.match(repo, /return null;/);
  const store = read('src/features/saved/savedVenues.ts');
  assert.match(store, /available: l !== null/);
  assert.match(read('src/features/venues/VenuePeekCard.tsx'), /\{saved\.available \? \(/);
  assert.match(read('src/app/(tabs)/saved.tsx'), /venues\.available \?/);
});

test('salvar não exige aceite dos Termos (não publica nem registra presença) e fica classificado no teste do banco', () => {
  assert.doesNotMatch(read('src/repositories/index.ts'), /toggleSavedVenue/);
  assert.match(read('supabase/tests/run.mjs'), /EXEMPT_TABLES = \[[^\]]*'saved_venues'/);
});
