// node --test scripts/nativo.test.mjs
// Preparação nativa (EAS): perfis existem, link de compartilhar nunca sai sem domínio, e nada secreto na configuração.
// Isto NÃO prova que o app funciona no aparelho: só o build da EAS e o teste em iPhone/Android provam.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const eas = JSON.parse(read('eas.json'));
const app = JSON.parse(read('app.json')).expo;

test('perfis de build da EAS com o domínio público (sem ele, o link de compartilhar vira só "/venue/…")', () => {
  for (const p of ['development', 'preview', 'production']) {
    assert.ok(eas.build[p], p);
    assert.match(eas.build[p].env.EXPO_PUBLIC_SITE_URL, /^https:\/\/[a-z0-9.-]+$/, p);
  }
});

test('nenhum segredo na configuração nativa (service_role, VAPID privada, senha de banco)', () => {
  const all = read('eas.json') + read('app.json');
  assert.doesNotMatch(all, /service_role|SERVICE_ROLE|VAPID_PRIVATE|postgres(ql)?:\/\/|sb_secret_/i);
});

test('permissões: localização só em uso, sem segundo plano; textos em português', () => {
  const loc = app.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-location')[1];
  assert.equal(loc.locationAlwaysAndWhenInUsePermission, false);
  assert.equal(loc.locationAlwaysPermission, false);
  assert.match(loc.locationWhenInUsePermission, /só quando você pede/);
  assert.ok(app.android.blockedPermissions.includes('android.permission.ACCESS_BACKGROUND_LOCATION'));
  const pick = app.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-image-picker')[1];
  assert.equal(pick.microphonePermission, false);
});

test('identificadores de loja definidos', () => {
  assert.equal(app.ios.bundleIdentifier, 'app.fomo.mobile');
  assert.equal(app.android.package, 'app.fomo.mobile');
});

test('links universais (iOS) e App Links (Android) configurados para os caminhos do app', async () => {
  assert.deepEqual(app.ios.associatedDomains, ['applinks:fomo-ten-tau.vercel.app']);
  const f = app.android.intentFilters[0];
  assert.equal(f.autoVerify, true);
  assert.deepEqual(f.data.map((d) => d.pathPrefix), ['/venue/', '/event/', '/convite/', '/u/', '/post/']);
  assert.ok(f.data.every((d) => d.scheme === 'https' && d.host === 'fomo-ten-tau.vercel.app'));
});

test('arquivos de verificação: só com as contas; nunca com valor falso', async () => {
  const { appleAssociation, androidAssetLinks, writeWellKnown, APP_PATHS } = await import('./well-known.mjs');
  assert.equal(appleAssociation(undefined), null);
  assert.equal(appleAssociation('abc'), null);
  assert.deepEqual(appleAssociation('ABCDE12345').applinks.details[0].appIDs, ['ABCDE12345.app.fomo.mobile']);
  assert.deepEqual(appleAssociation('ABCDE12345').applinks.details[0].components.map((c) => c['/']), APP_PATHS);
  const fp = Array.from({ length: 32 }, () => 'AB').join(':');
  assert.equal(androidAssetLinks(''), null);
  assert.equal(androidAssetLinks('xx'), null);
  assert.deepEqual(androidAssetLinks(fp.toLowerCase())[0].target.sha256_cert_fingerprints, [fp]);
  const { mkdtempSync, existsSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const d = mkdtempSync(`${tmpdir()}/wk-`);
  assert.deepEqual(writeWellKnown(d, {}), []);
  assert.equal(existsSync(`${d}/.well-known`), false, 'sem as variáveis não cria nem a pasta');
  assert.deepEqual(writeWellKnown(d, { APPLE_TEAM_ID: 'ABCDE12345', ANDROID_CERT_SHA256: fp }), ['apple-app-site-association', 'assetlinks.json']);
  const v = JSON.parse(read('vercel.json'));
  assert.ok(v.headers.some((h) => h.source === '/.well-known/apple-app-site-association' && h.headers[0].value === 'application/json'));
});

test('R8: o seletor de tema aparece também no app instalado, porque lá ele agora funciona (recarrega)', () => {
  const s = read('src/app/settings.tsx');
  assert.match(s, /<Appear index=\{3\} style=\{styles\.group\}>\s*<Text variant="mono" tone="muted">aparência<\/Text>/);
  assert.doesNotMatch(s, /\{Platform\.OS === 'web' \? <Appear index=\{3\} style=\{styles\.group\}>\s*<Text variant="mono" tone="muted">aparência/);
  assert.match(s, /No app, trocar o tema reabre a tela por um instante/);
  assert.match(read('src/theme/mode.ts'), /reloadAppAsync\('tema'\)/);
});
