// node --experimental-strip-types --test scripts/push-nativo.test.mjs
// R8 · push no app instalado: mensagem para a Expo, leitura de tickets/recibos (tokens mortos), link seguro no toque,
// mesma interface web/nativo e permissão só por gesto. O banco está em supabase/tests/run.mjs ("push nativo").
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chunk, expoHeaders, readReceipts, readTickets, toExpoMessage, EXPO_BATCH } from '../supabase/functions/push-dispatch/expo.ts';
import { safePushPath } from '../src/features/push/pushPath.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
const row = (o = {}) => ({ queue_id: 1, sub_id: 's1', platform: 'android', endpoint: 'ExponentPushToken[abcdefghij]', title: 'Oi', body: 'Bora', url: '/venue/x', tag: 'follow', ...o });

test('mensagem para a Expo: mesmo texto e link do Web Push, canal do Android e prioridade', () => {
  const m = toExpoMessage(row());
  assert.equal(m.to, 'ExponentPushToken[abcdefghij]');
  assert.deepEqual(m.data, { url: '/venue/x', tag: 'follow' });
  assert.equal(m.channelId, 'default'); assert.equal(m.priority, 'high'); assert.equal(m.sound, 'default');
  assert.equal(m.collapseId, 'follow');
  assert.equal(toExpoMessage(row({ tag: 'nudge' })).priority, 'normal', 'cutucada não acorda o aparelho com prioridade alta');
  assert.equal(toExpoMessage(row({ url: 'https://evil.example' })).data.url, '/', 'link de fora vira a página inicial');
  assert.equal(toExpoMessage(row({ tag: null })).collapseId, undefined);
});

test('tickets: ok guarda recibo, DeviceNotRegistered apaga o token, outro erro conta falha, sem resposta = falha de tudo', () => {
  const rows = [row({ queue_id: 1, sub_id: 'a' }), row({ queue_id: 2, sub_id: 'b' }), row({ queue_id: 3, sub_id: 'c' })];
  const o = readTickets(rows, [{ status: 'ok', id: 't1' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }, { status: 'error', details: { error: 'MessageRateExceeded' } }]);
  assert.deepEqual(o, { sent: [1, 2], ok: ['a'], gone: ['b'], failed: ['c'], ticketIds: ['t1'], ticketSubs: ['a'] });
  const down = readTickets(rows, null);
  assert.deepEqual(down.failed, ['a', 'b', 'c']); assert.deepEqual(down.sent, [], 'rede caiu: nada marcado, a fila tenta de novo');
  assert.deepEqual(readTickets(rows, [{ status: 'ok', id: 't1' }]).failed, ['b', 'c'], 'resposta curta: o que faltou é falha');
});

test('recibos: DeviceNotRegistered apaga; recibo ainda ausente fica para a próxima rodada', () => {
  const r = readReceipts(['t1', 't2', 't3'], { t1: { status: 'ok' }, t2: { status: 'error', details: { error: 'DeviceNotRegistered' } } });
  assert.deepEqual(r, { checked: ['t1'], gone: ['t2'] });
  assert.deepEqual(readReceipts(['t1'], null), { checked: [], gone: [] });
  assert.deepEqual(readReceipts(['t9'], { t9: { status: 'error', details: { error: 'MessageTooBig' } } }), { checked: ['t9'], gone: [] });
});

test('lotes de até 100 e token de acesso da Expo opcional', () => {
  assert.equal(EXPO_BATCH, 100);
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.equal(chunk(Array.from({ length: 250 }), EXPO_BATCH).length, 3);
  assert.equal(expoHeaders(null).authorization, undefined);
  assert.equal(expoHeaders('xyz').authorization, 'Bearer xyz');
});

test('simulação de uma rodada: 3 aparelhos de 2 pessoas, um desinstalado', () => {
  const rows = [row({ queue_id: 10, sub_id: 'lia-android' }), row({ queue_id: 10, sub_id: 'lia-iphone', platform: 'ios' }), row({ queue_id: 11, sub_id: 'teo-velho' })];
  const o = readTickets(rows, [{ status: 'ok', id: 'r1' }, { status: 'ok', id: 'r2' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }]);
  assert.deepEqual([...new Set(o.sent)], [10, 11], 'os dois itens saem da fila');
  assert.deepEqual(o.gone, ['teo-velho']);
  // 15 min depois, o recibo do iPhone diz que o app foi apagado
  const r = readReceipts(o.ticketIds, { r1: { status: 'ok' }, r2: { status: 'error', details: { error: 'DeviceNotRegistered' } } });
  assert.deepEqual(r, { checked: ['r1'], gone: ['r2'] });
});

test('toque na notificação só abre caminho interno do app', () => {
  assert.equal(safePushPath('/venue/1?x=1'), '/venue/1?x=1');
  for (const bad of ['https://evil.example', '//evil.example', 'javascript:alert(1)', '/\\evil', '', null, 42, '/a\nb', `/${'x'.repeat(400)}`])
    assert.equal(safePushPath(bad), null, String(bad));
});

test('web e app instalado exportam a mesma interface de push', () => {
  const names = (src) => new Set([...src.matchAll(/export (?:async )?function (\w+)/g)].map((m) => m[1])
    .concat([...src.matchAll(/export \{([^}]+)\} from/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().replace(/^type /, '')))));
  const web = names(read('src/features/push/push.ts'));
  const nat = names(read('src/features/push/push.native.ts'));
  assert.deepEqual([...web].sort(), [...nat].sort());
  // ninguém importa o webPush direto (senão o app instalado ficaria sem push)
  const walk = (d) => readdirSync(join(root, d)).flatMap((f) => statSync(join(root, d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]);
  const direct = walk('src').filter((f) => /\.tsx?$/.test(f) && !f.startsWith('src/features/push/') && /features\/push\/webPush'/.test(read(f)));
  assert.deepEqual(direct, []);
});

test('permissão só num toque: nada pede permissão na abertura', () => {
  const nat = read('src/features/push/push.native.ts');
  const body = nat.slice(nat.indexOf('export async function enablePush'), nat.indexOf('export async function disablePush'));
  assert.match(body, /requestPermissionsAsync/);
  assert.equal(nat.match(/requestPermissionsAsync/g).length, 1, 'só o enablePush pede');
  assert.doesNotMatch(read('src/app/_layout.tsx'), /enablePush|requestPermissions/);
  // permissão tirada nos Ajustes: o servidor para de mandar para o aparelho
  assert.match(nat, /if \(perm\.status !== 'granted'\) \{\s*\/\/ a pessoa tirou a permissão/);
});

test('o despacho usa as funções novas e o plugin está no app.json', () => {
  const fn = read('supabase/functions/push-dispatch/index.ts');
  for (const f of ['push_claim_all', 'push_done_all', 'push_receipts_due', 'push_receipts_done']) assert.match(fn, new RegExp(`'${f}'`));
  assert.doesNotMatch(fn, /rpc\('push_claim'/);
  const plugins = JSON.parse(read('app.json')).expo.plugins;
  const n = plugins.find((p) => Array.isArray(p) && p[0] === 'expo-notifications');
  assert.ok(n, 'plugin expo-notifications'); assert.equal(n[1].defaultChannel, 'default');
  assert.match(read('package.json'), /"expo-notifications": "~58\.1\.9"/, 'versão do SDK 58');
  assert.doesNotMatch(read('src/features/push/push.native.ts'), /service_role|SERVICE_ROLE/);
});

test('iOS: criptografia isenta declarada (só HTTPS), para o TestFlight não travar em cada build', () => {
  assert.equal(JSON.parse(read('app.json')).expo.ios.config.usesNonExemptEncryption, false);
});
