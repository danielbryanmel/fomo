// node --experimental-strip-types --test scripts/presence.test.mjs
// R2a · Presença em sequência: regras da leitura reaproveitada e do encadeamento check-in → relato.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { clearlyNotLive } from '../src/lib/events.ts';
import {
  FIX_MAX_ACCURACY_M, FIX_MAX_AGE_MS, PRESENCE_TAP_BUDGET, afterCheckin, clearPresenceFix, freshPresenceFix, isFixFresh, rememberPresenceFix,
} from '../src/features/presence/presenceFix.ts';

const P = { latitude: -23.5253, longitude: -46.6669 };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('leitura recente e precisa vale; velha, imprecisa, sem precisão ou do futuro não vale', () => {
  const now = 1_000_000_000;
  assert.equal(isFixFresh({ point: P, accuracyM: 30, at: now - 60_000 }, now), true);
  assert.equal(isFixFresh({ point: P, accuracyM: 30, at: now - FIX_MAX_AGE_MS - 1 }, now), false, 'mais de 3 min');
  assert.equal(isFixFresh({ point: P, accuracyM: FIX_MAX_ACCURACY_M + 1, at: now }, now), false, 'imprecisa');
  assert.equal(isFixFresh({ point: P, accuracyM: null, at: now }, now), false, 'sem precisão conhecida');
  assert.equal(isFixFresh({ point: P, accuracyM: 30, at: now + 5_000 }, now), false, 'relógio voltou');
  assert.equal(isFixFresh(null, now), false);
});

test('guarda, entrega dentro do prazo e some depois de usada', () => {
  const now = 2_000_000_000;
  rememberPresenceFix(P, 40, now);
  assert.deepEqual(freshPresenceFix(now + 60_000)?.point, P);
  assert.equal(freshPresenceFix(now + FIX_MAX_AGE_MS + 1), null);
  rememberPresenceFix(P, 40, now);
  clearPresenceFix();
  assert.equal(freshPresenceFix(now), null);
});

test('depois do check-in: relato só para check-in novo em rolê acontecendo agora', () => {
  assert.equal(afterCheckin(true, true), 'report');
  assert.equal(afterCheckin(false, true), 'done', 'check-in antecipado (até 3 h antes) não pede relato');
  assert.equal(afterCheckin(true, false), 'done', 'quem só atualiza o check-in não é levado ao relato');
});

test('orçamento de toques do fluxo é 6', () => {
  assert.equal(PRESENCE_TAP_BUDGET, 6);
});

test('a leitura reaproveitada nunca é gravada em disco', () => {
  const src = read('src/features/presence/presenceFix.ts');
  assert.doesNotMatch(src, /AsyncStorage|localStorage|sessionStorage|indexedDB/);
});

test('relato: usa a leitura do "Tô aqui" antes de ler de novo, e o "Tentar de novo" sempre lê de novo', () => {
  const src = read('src/app/report/[id].tsx');
  assert.match(src, /let fix = force \? null : freshPresenceFix\(\);/);
  assert.match(src, /checkLocation\(true\)/);
  assert.match(src, /clearPresenceFix\(\);\s*notifyLiveChanged\(\);/, 'relato aceito descarta a leitura e avisa o mapa');
});

test('relato e check-in têm trava contra toque duplo', () => {
  for (const f of ['src/app/report/[id].tsx', 'src/app/checkin/[id].tsx']) {
    const src = read(f);
    assert.match(src, /if \(inFlight\.current/, f);
    assert.match(src, /inFlight\.current = false;/, f);
  }
});

test('check-in novo em rolê ao vivo segue direto para o "Como tá?" (replace, sem voltar ao mapa)', () => {
  const src = read('src/app/checkin/[id].tsx');
  assert.match(src, /afterCheckin\(live, !me\) === 'report'/);
  assert.match(src, /router\.replace\(\{ pathname: '\/report\/\[id\]', params: \{ id, de: 'checkin' \} \}\)/);
});

test('vibe e fila continuam obrigatórias (contrato atual do banco até a R2b)', () => {
  const src = read('src/app/report/[id].tsx');
  assert.match(src, /!crowd \|\| !vibe \|\| !queue\) return;/);
});

test('folha dos Termos ignora "Agora não" no instante em que abre (toque duplo não recusa sem querer)', () => {
  const src = read('src/features/legal/ConsentSheet.tsx');
  assert.match(src, /if \(!ok && Date\.now\(\) - openedAt\.current < 600\) return;/);
});

for (const f of ['src/app/report/[id].tsx', 'src/app/checkin/[id].tsx']) {
  test(`${f}: só tokens da R0 (sem hex, rgba, tamanho de letra ou raio literal)`, () => {
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.deepEqual(src.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [], []);
    assert.deepEqual(src.match(/fontSize:\s*\d/g) ?? [], []);
    assert.deepEqual(src.match(/borderRadius:\s*\d/g) ?? [], []);
  });
}

test('relógio errado do aparelho não barra relato que o servidor aceitaria (folga de 30 min)', () => {
  const start = Date.parse('2026-12-24T23:00:00Z'), end = Date.parse('2026-12-25T04:00:00Z');
  const e = { status: 'approved', startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString() };
  assert.equal(clearlyNotLive(e, start - 20 * 60_000), false, '20 min antes: deixa o servidor decidir');
  assert.equal(clearlyNotLive(e, start - 40 * 60_000), true);
  assert.equal(clearlyNotLive(e, end + 20 * 60_000), false);
  assert.equal(clearlyNotLive(e, end + 40 * 60_000), true);
  assert.equal(clearlyNotLive({ ...e, status: 'pending' }, start + 1), true);
});

test('relato: ponto com mais de 3 min é relido antes de enviar; longe não envia', () => {
  const src = read('src/app/report/[id].tsx');
  assert.match(src, /Date\.now\(\) - pointAt\.current > FIX_MAX_AGE_MS/);
  assert.match(src, /const fresh = await checkLocation\(true\);/);
  assert.match(src, /> LIVE_RULES\.maxDistanceM\) return;/);
});

test('relato recusado por intervalo vira "já está valendo", não erro', () => {
  const src = read('src/app/report/[id].tsx');
  assert.match(src, /já informou/);
  assert.match(src, /Seu relato já está valendo/);
});
