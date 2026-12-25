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
