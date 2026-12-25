// node --test scripts/legal-unico.test.mjs
// Textos legais: uma fonte só (src/features/legal/texts.ts) e o que eles prometem existe no app.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
const walk = (d) => readdirSync(join(root, d)).flatMap((f) => {
  const p = join(d, f); return statSync(join(root, p)).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : [];
});
const texts = read('src/features/legal/texts.ts');

test('uma fonte só: a página /legal renderiza o texts.ts e não tem texto próprio', () => {
  const page = read('src/app/legal.tsx');
  assert.match(page, /import \{ LEGAL_UPDATED, PRIVACY, TERMS \} from '@\/features\/legal\/texts';/);
  assert.doesNotMatch(page, /\{ h: '/, 'nenhum bloco de texto legal dentro da página');
  const outros = walk('src').filter((f) => f !== 'src/features/legal/texts.ts' && /\{ h: 'Seus direitos'|\{ h: 'O que coletamos'|title: 'Política de Privacidade'/.test(read(f)));
  assert.deepEqual(outros, [], 'texto legal duplicado em outro arquivo');
});

test('o aviso de consentimento abre a página que usa esta fonte', () => {
  assert.match(read('src/features/legal/ConsentSheet.tsx'), /router\.push\('\/legal'\)/);
});

test('o que o texto promete existe no app', () => {
  // excluir conta
  assert.match(texts, /Configurações › Excluir conta/);
  assert.ok(existsSync(join(root, 'src/app/excluir-conta.tsx')));
  assert.match(read('src/app/settings.tsx'), /Excluir conta/);
  // fotos sem a localização embutida
  assert.match(texts, /localização gravada dentro da foto \(metadados\) é removida/);
  assert.match(read('src/features/compose/photos.ts'), /remove EXIF\/GPS/);
  // senha vazada (Have I Been Pwned, só prefixo)
  assert.match(texts, /Have I Been Pwned/);
  assert.match(read('src/lib/pwned.ts'), /api\.pwnedpasswords\.com\/range\/\$\{prefix\}/);
  // 18+
  assert.match(texts, /18 anos ou mais/);
  // contato do responsável vem da configuração, não de texto solto
  assert.match(texts, /LEGAL_OWNER\.name/);
});

test('a página mostra a versão aceita e a data', () => {
  const page = read('src/app/legal.tsx');
  assert.match(page, /Versão \{TERMS_VERSION\}/);
  assert.match(page, /atualizado em \{LEGAL_UPDATED\}/);
});
