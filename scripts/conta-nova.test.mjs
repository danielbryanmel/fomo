// node --experimental-strip-types --test scripts/conta-nova.test.mjs
// Laboratório · conta nova: liga só no laboratório, só com dados locais, e zera tudo que é da pessoa.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { resolveScenario } from '../src/mocks/scenarioParse.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('parâmetro da URL liga, guarda na aba e "padrao" desliga', () => {
  assert.deepEqual(resolveScenario('?cenario=conta-nova', null), { scenario: 'conta-nova', store: 'conta-nova' });
  assert.deepEqual(resolveScenario('', 'conta-nova'), { scenario: 'conta-nova', store: undefined });
  assert.deepEqual(resolveScenario('?cenario=padrao', 'conta-nova'), { scenario: null, store: null });
  assert.deepEqual(resolveScenario('?cenario=qualquer', null), { scenario: null, store: undefined });
  assert.deepEqual(resolveScenario('', 'lixo'), { scenario: null, store: undefined });
});

test('só existe no laboratório, na web e com os dados de demonstração (nunca Supabase)', () => {
  const s = read('src/mocks/scenario.ts');
  assert.match(s, /if \(!lab \|\| Platform\.OS !== 'web'/);
  // quem consome são só os repositórios MOCK e o selo de ambiente
  for (const f of ['src/mocks/data.ts', 'src/repositories/mock/index.ts', 'src/repositories/mock/social2.ts', 'src/repositories/mock/social4.ts'])
    assert.match(read(f), /freshAccount/, f);
  assert.doesNotMatch(read('src/repositories/supabase/index.ts'), /scenario|freshAccount/);
  // build de produção nunca liga o laboratório
  assert.match(read('scripts/build-web.mjs'), /laboratório .* só em Preview\/development; produção nunca/);
});

test('a tela avisa que é laboratório (o selo some só em produção)', () => {
  const b = read('src/components/EnvBadge.tsx');
  assert.match(b, /if \(isProductionBackend\) return null;/);
  assert.match(b, /LAB · conta nova/);
});

test('zera tudo que é da pessoa ou a liga a outras pessoas', () => {
  const d = read('src/mocks/data.ts');
  for (const re of [/keep\(posts, \(p\) => p\.authorId !== CURRENT_USER_ID\)/, /keep\(follows, \(f\) => f\.followerId !== CURRENT_USER_ID && f\.followeeId !== CURRENT_USER_ID\)/,
    /keep\(reviews,/, /keep\(checkIns,/, /notifications\.splice\(0, notifications\.length\)/, /saved\.events\.clear\(\)/, /isModerator: false/,
    /defaultCheckinVisibility: 'friends'/, /if \(freshAccount\) emptyForFreshAccount\(\);/]) assert.match(d, re);
  const s2 = read('src/repositories/mock/social2.ts');
  assert.match(s2, /convs\.splice\(0, convs\.length\)/); assert.match(s2, /g\.members\.delete\(ME\)/);
  const s4 = read('src/repositories/mock/social4.ts');
  assert.match(s4, /highlights\.splice\(0, highlights\.length\)/);
  const m = read('src/repositories/mock/index.ts');
  for (const re of [/if \(freshAccount\) return \{ level: 1, xp: 0/, /if \(freshAccount\) return \{ year: .* checkins: 0/, /!freshAccount \|\| u\.id !== ME/,
    /userId === db\.profiles\[0\]\?\.id && !freshAccount/, /freshAccount \? \{ joined: 0, active: 0/]) assert.match(m, re);
});

test('a varredura de telas tem o modo conta nova e confere o selo em cada tela', () => {
  const v = read('scripts/lab/varredura.py');
  assert.match(v, /CENARIO = os\.environ\.get\('CENARIO', ''\)/);
  assert.match(v, /sessionStorage\.setItem\('fomo\.lab\.cenario'/);
  assert.match(v, /selo do cenário não apareceu/);
  assert.match(v, /primeira-abertura/);
});

test('achado pelo cenário: o card "Seu ano no rolê saiu" só aparece se houver check-in no ano', () => {
  const p = read('src/components/feed/YearPromo.tsx');
  assert.match(p, /if \(!hasYearToShow\(year\.data\)\) return null;/);
  assert.match(p, /return !!y && y\.checkins > 0;/);
  assert.match(read('src/app/retrospectiva.tsx'), /y\.checkins === 0 \?/, 'a retrospectiva usa o mesmo critério de "vazio"');
});

test('achado pelo cenário: "Postar fotos de um rolê" (perfil vazio) é alvo de 44 px', () => {
  const p = read('src/features/profile/ProfileView.tsx');
  assert.match(p, /<Link href="\/compose" asChild>\s*\{\/\*[^*]*\*\/\}\s*<Pressable style=\{styles\.emptyCta\} accessibilityRole="link">/);
  assert.match(p, /emptyCta: \{ minHeight: minTouch,/);
});
