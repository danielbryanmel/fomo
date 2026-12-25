// node --experimental-strip-types --test scripts/tema-nativo.test.mjs
// R8 · tema claro/escuro no app instalado: decidido na abertura (preferência ou sistema), troca recarrega,
// stories ficam escuros, mapa e navegação acompanham, e a web continua como era.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { needsReload, parsePref, resolveMode } from '../src/theme/themeResolve.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('preferência: salva vale; lixo ou nada = padrão da plataforma', () => {
  assert.equal(parsePref('light', 'system'), 'light');
  assert.equal(parsePref('system', 'dark'), 'system');
  assert.equal(parsePref('azul', 'system'), 'system');
  assert.equal(parsePref(null, 'dark'), 'dark');
});

test('"sistema" segue o aparelho; sem resposta, noite', () => {
  assert.equal(resolveMode('system', 'light'), 'light');
  assert.equal(resolveMode('system', 'dark'), 'dark');
  assert.equal(resolveMode('system', null), 'dark');
  assert.equal(resolveMode('light', 'dark'), 'light', 'escolha explícita vence o sistema');
});

test('troca no app instalado só recarrega quando o resultado muda', () => {
  assert.equal(needsReload('dark', 'light', 'dark'), true);
  assert.equal(needsReload('dark', 'system', 'dark'), false, 'escuro → automático num celular escuro: nada muda');
  assert.equal(needsReload('light', 'system', 'light'), false);
  assert.equal(needsReload('light', 'dark', 'light'), true);
});

test('app instalado: cores e termômetro do tema decidido na abertura, antes de qualquer estilo', () => {
  const t = read('src/theme/tokens.ts');
  assert.match(t, /export const nativeMode: ThemeMode = Platform\.OS === 'web' \? 'dark' : initialNativeMode\(\);/);
  assert.match(t, /: nativeMode === 'light' \? lightColors : darkColors;/);
  assert.match(t, /: nativeMode === 'light' \? heatLight : heatDark;/);
  // leitura síncrona: o localStorage do expo-sqlite entra antes, no próprio módulo
  const n = read('src/theme/nativeScheme.native.ts');
  assert.match(n, /^import 'expo-sqlite\/localStorage\/install';/m);
  assert.match(n, /DEFAULT_PREF: ThemePref = 'system'/, 'no app, sem escolha, segue o sistema');
  // web não carrega o SQLite
  assert.doesNotMatch(read('src/theme/nativeScheme.ts'), /expo-sqlite/);
  // o sistema só informa claro/escuro se o app não estiver travado no escuro
  assert.equal(JSON.parse(read('app.json')).expo.userInterfaceStyle, 'automatic');
});

test('web continua igual: variáveis CSS, padrão noite, troca sem recarregar', () => {
  const t = read('src/theme/tokens.ts');
  assert.match(t, /Platform\.OS === 'web'\s*\? \(asVars\(darkColors/);
  assert.match(read('src/theme/nativeScheme.ts'), /DEFAULT_PREF: ThemePref = 'dark'/);
  const m = read('src/theme/mode.ts');
  assert.match(m, /if \(!web\) \{[\s\S]*?return;\s*\}\s*mode = resolve\(p\);\s*apply\(\);/);
  assert.match(read('src/app/_layout.tsx'), /dark: Platform\.OS === 'web' \|\| nativeMode === 'dark'/);
});

test('sobre a foto (stories) fica sempre escuro, também no app instalado', () => {
  assert.match(read('src/theme/tokens.ts'), /export const nightColors: typeof darkColors = Platform\.OS === 'web' \? colors : darkColors;/);
  const s = read('src/app/story/[id].tsx');
  assert.match(s, /const night = nightColors;/);
  assert.doesNotMatch(s, /(?<![a-zA-Z])colors\.text\b(?!Secondary|Muted|On)/, 'nada sobre a foto usa a cor de texto do tema');
  assert.ok((s.match(/styles\.onPhoto/g) ?? []).length >= 6, 'textos sobre a foto com cor da noite');
  assert.match(s, /onPhoto: \{ color: night\.text \}/);
});

test('mapa nativo, barra de status e fundo da janela acompanham o tema', () => {
  const m = read('src/components/map/ExploreMap.tsx');
  assert.match(m, /userInterfaceStyle=\{nativeMode\}/);
  assert.match(m, /customMapStyle=\{nativeMode === 'dark' \? DARK_STYLE : LIGHT_STYLE\}/);
  const l = read('src/app/_layout.tsx');
  assert.match(l, /<StatusBar style=\{themeModeNow === 'light' \? 'dark' : 'light'\} \/>/);
  assert.match(l, /SystemUI\.setBackgroundColorAsync\(colors\.background\)/);
});

test('rodando de verdade o tokens.ts como no app (Platform/Appearance simulados): escolhe o tema certo', async () => {
  const { execFileSync } = await import('node:child_process');
  const root = new URL('..', import.meta.url).pathname;
  const run = (os, scheme, store = []) => JSON.parse(execFileSync(process.execPath,
    ['--experimental-strip-types', '--no-warnings', '--import', './scripts/lib/rn-sim.mjs', './scripts/lib/sim-theme.mjs'],
    { cwd: root, env: { ...process.env, SIM_OS: os, SIM_SCHEME: scheme, SIM_STORE: JSON.stringify(store) } }).toString());
  assert.deepEqual(run('ios', 'light'), { mode: 'light', bg: '#F4F1F6', light: true, night: true }, 'iPhone claro, sem escolha → claro');
  assert.equal(run('android', 'dark').mode, 'dark', 'Android escuro, sem escolha → escuro');
  assert.equal(run('android', 'light', [['fomo.theme.v1', 'dark']]).mode, 'dark', 'escolheu noite: vale mesmo com o celular claro');
  assert.equal(run('ios', 'dark', [['fomo.theme.v1', 'light']]).mode, 'light');
  assert.equal(run('ios', 'null').mode, 'dark', 'sistema sem resposta → noite');
  assert.equal(run('ios', 'light').night, true, 'stories: cores da noite mesmo no claro');
  assert.equal(run('web', 'light').bg, 'var(--c-background)', 'web: continua em variáveis CSS');
});
