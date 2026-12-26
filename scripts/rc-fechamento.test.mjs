// node --experimental-strip-types --test scripts/rc-fechamento.test.mjs
// Sprint RC: correções com origem em erro real de produção ou na auditoria (lógica real, não regex, quando possível).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isDuplicate, okIfDuplicate } from '../src/repositories/supabase/duplicate.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const boom = (e) => new Error(`amigável: ${e.message}`);

test('duplicata (23505) em alternância = resultado desejado, não erro na tela', () => {
  assert.equal(isDuplicate({ code: '23505', message: 'duplicate key value violates unique constraint "likes_pkey"' }), true);
  assert.equal(isDuplicate({ message: 'duplicate key value violates unique constraint' }), true);
  assert.equal(isDuplicate({ code: '42501', message: 'permission denied' }), false);
  assert.equal(isDuplicate(null), false);
  assert.deepEqual(okIfDuplicate({ data: [1], error: null }, boom), { data: [1], duplicate: false });
  assert.deepEqual(okIfDuplicate({ data: null, error: { code: '23505', message: 'duplicate key' } }, boom), { data: null, duplicate: true });
  assert.throws(() => okIfDuplicate({ data: null, error: { code: '42501', message: 'permission denied' } }, boom), /amigável: permission denied/);
});

test('salvar rolê, salvar post, seguir e salvar lugar toleram toque duplo (como o curtir já fazia)', () => {
  const idx = read('src/repositories/supabase/index.ts');
  assert.match(idx, /okIfDuplicate\(await sb\(\)\.from\('saved_events'\)\.insert/);
  assert.match(idx, /okIfDuplicate\(await sb\(\)\.from\('saved_posts'\)\.insert/);
  assert.match(idx, /okIfDuplicate\(await sb\(\)\.from\('follows'\)\.insert/);
  assert.match(idx, /if \(!ins\.duplicate\) return/);
  assert.match(read('src/repositories/supabase/venues.ts'), /okIfDuplicate\(await sb\(\)\.from\('saved_venues'\)\.insert/);
  // nenhuma inserção de alternância "crua" sobrou nessas tabelas
  assert.doesNotMatch(idx, /check\(await sb\(\)\.from\('(saved_events|saved_posts|follows)'\)\.insert/);
});

test('convite: concordância certa e o que falta para o selo', async () => {
  const { inviteProgressText: t } = await import('../src/features/share/inviteProgress.ts');
  assert.equal(t({ joined: 3, active: 2, goal: 5 }), 'Faltam 3 amigos ativos (ativo = fez o 1º check-in ou post). 1 entrou e ainda não fez o 1º check-in.');
  assert.equal(t({ joined: 4, active: 4, goal: 5 }), 'Falta 1 amigo ativo (ativo = fez o 1º check-in ou post).');
  assert.equal(t({ joined: 6, active: 2, goal: 5 }).endsWith('4 entraram e ainda não fizeram o 1º check-in.'), true);
  assert.equal(t({ joined: 9, active: 5, goal: 5 }), 'O selo já está no seu perfil.');
});

test('excluir conta: existe o caminho que os Termos prometem (Configurações › Excluir conta)', async () => {
  const { canDelete, DELETE_WORD } = await import('../src/features/auth/deleteAccount.ts');
  assert.equal(DELETE_WORD, 'EXCLUIR');
  assert.equal(canDelete('EXCLUIR'), true);
  assert.equal(canDelete('  excluir '), true);
  assert.equal(canDelete('EXCLUI'), false);
  assert.equal(canDelete(''), false);
  const settings = read('src/app/settings.tsx');
  assert.match(settings, /label="Excluir conta"/);
  assert.match(settings, /router\.push\('\/excluir-conta'\)/);
  const screen = read('src/app/excluir-conta.tsx');
  assert.match(screen, /await auth\.deleteAccount\(\)/);
  assert.match(screen, /if \(!canDelete\(word\) \|\| busy\) return;/, 'só exclui com a palavra digitada');
  assert.match(screen, /disabled=\{!canDelete\(word\)\}/);
  const legal = read('src/features/legal/texts.ts');
  assert.match(legal, /Configurações › Excluir conta/, 'o texto legal aponta para um caminho que agora existe');
});

test('texto legal (fonte única, texts.ts) não manda pedir exclusão por formulário', () => {
  const legal = read('src/features/legal/texts.ts');
  assert.match(legal, /Configurações › Excluir conta/);
  assert.doesNotMatch(legal, /exclusão da conta e dos dados pelo "Reportar problema"/, 'a versão antiga mandava pedir pelo formulário');
});

test('excluir conta não promete mais do que faz: fotos são "melhor esforço" e a tela diz isso', () => {
  const auth = read('src/features/auth/AuthProvider.tsx');
  assert.match(auth, /segue: a conta é apagada mesmo assim/, 'o app apaga fotos em melhor esforço');
  assert.match(read('src/app/excluir-conta.tsx'), /Se a conexão cair no meio, alguma pode ficar no servidor/);
});

test('balão da minha mensagem: texto e horário com textOnAccent nos dois temas (antes 3,72:1 e 2,91:1)', () => {
  const m = read('src/app/messages/[id].tsx');
  assert.match(m, /mineText: \{ color: colors\.textOnAccent \}/);
  assert.match(m, /timeMine: \{ color: colors\.textOnAccent \}/);
  assert.doesNotMatch(m, /rgba\(|'#[0-9a-fA-F]{3,8}'/, 'sem cor solta na conversa');
  assert.match(m, /time: \{ fontSize: typeScale\.label/);
});

test('R8: /excluir-conta é também a página pública de exclusão (Google Play): sem login explica e oferece e-mail', () => {
  const s = read('src/app/excluir-conta.tsx');
  assert.match(s, /\) : auth\.status === 'mock' \? \(\s*<Text variant="caption" tone="muted">Modo demonstração/, '"modo demonstração" só no modo demonstração');
  assert.match(s, /Para excluir, entre na sua conta/);
  assert.match(s, /router\.push\('\/login'\)/);
  assert.match(s, /mailto:\$\{LEGAL_OWNER\.email\}/);
});
