// node --experimental-strip-types --test scripts/perfil.test.mjs
// R6 · Perfil: identidade e lugares primeiro; gamificação discreta; mapa pessoal só para a própria pessoa.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { placesFrom, project } from '../src/features/profile/personalPlaces.ts';

const post = (venue, lat, lon, when) => ({ createdAt: when, experienceDate: null, event: { venueName: venue, title: venue, latitude: lat, longitude: lon } });

test('lugares: agrupa por nome, conta visitas, mais visitado primeiro, ignora post sem rolê', () => {
  const p = placesFrom([post('Bar A', -23.56, -46.69, '2026-12-01'), post('bar a', -23.56, -46.69, '2026-12-10'), post('Bar B', -23.55, -46.68, '2026-12-20'),
    { createdAt: '2026-12-21', event: null }]);
  assert.deepEqual(p.map((x) => [x.name, x.visits]), [['Bar A', 2], ['Bar B', 1]]);
  assert.equal(p[0].last, '2026-12-10');
});

test('projeção: dentro da caixa, com margem; um ponto fica no centro', () => {
  assert.deepEqual(project([{ latitude: -23.5, longitude: -46.6 }]), [{ x: 0.5, y: 0.5 }]);
  const pts = project([{ latitude: -23.50, longitude: -46.70 }, { latitude: -23.60, longitude: -46.60 }, { latitude: -23.55, longitude: -46.65 }]);
  for (const q of pts) { assert.ok(q.x >= 0.1 && q.x <= 0.9, `x ${q.x}`); assert.ok(q.y >= 0.1 && q.y <= 0.9, `y ${q.y}`); }
  assert.ok(pts[0].y < pts[1].y, 'norte em cima');
});

const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const header = code(readFileSync(new URL('../src/components/profile/ProfileHeader.tsx', import.meta.url), 'utf8'));
const view = code(readFileSync(new URL('../src/features/profile/ProfileView.tsx', import.meta.url), 'utf8'));

test('cabeçalho: identidade e três números de mesmo peso; sem cartão de nível, XP, barra ou selos', () => {
  assert.doesNotMatch(header, /ProgressBar|LEVELS|XP|HonorsRow|credibilidade/);
  assert.deepEqual([...header.matchAll(/<Tile value=/g)].length, 3);
});

test('perfil: aba "Lugares" primeiro e padrão; mapa pessoal só no próprio perfil; reputação discreta no fim', () => {
  assert.match(view, /\{ key: 'experiences', label: 'Lugares' \},\n\s*\{ key: 'posts'/);
  assert.match(view, /useState<Tab>\('experiences'\)/);
  assert.match(view, /relationship\.isSelf \? <PersonalMap/);
  const rep = view.indexOf('<ReputationSummary'), tabs = view.indexOf('<SegmentedTabs');
  assert.ok(rep > tabs, 'reputação depois do conteúdo');
});
