// node --test scripts/places/base-json.test.mjs — camada de base estática a partir do piloto.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classify } from './import-pilot.mjs';
import { toBaseJson } from './base-json.mjs';

const REL = '2026-12-16.0';
const fontes = (license = 'CDLA-Permissive-2.0') => [{ dataset: 'meta', record_id: 'r', property: '', license }];
const ov = (id, nome, cat, lat, lon, extra = {}) => ({ id, nome, cat, confidence: 0.9, lat, lon, release: REL,
  enderecos: [{ freeform: 'Rua X, 1', locality: 'São Paulo', postcode: '01000-000' }], telefones: [], sites: [], redes: [], fontes: fontes(), ...extra });
const curados = [{ id: 'v1', name: 'Boca de Ouro', latitude: -23.55974, longitude: -46.683669 }];

test('só candidatos limpos entram; curado, duplicata, restaurante, licença ruim e baixa confiança ficam fora', () => {
  const res = classify([
    ov('a', 'Bar Novo da Esquina', 'bar', -23.561, -46.69),
    ov('b', 'Boca de Ouro', 'bar', -23.55975, -46.68367),          // mesmo curado
    ov('c', 'Bar Novo da Esquina', 'bar', -23.56101, -46.69001),   // duplicata interna
    ov('d', 'Cantina', 'restaurant', -23.562, -46.691),            // fora do escopo
    ov('e', 'Clube X', 'dance_club', -23.563, -46.692, { fontes: fontes('ODbL-1.0') }), // licença não permitida
    ov('f', 'Pub Fraco', 'pub', -23.564, -46.693, { confidence: 0.4 }),
  ], curados, { release: REL, batchId: 'lote' });
  const j = toBaseJson(res, { release: REL });
  assert.deepEqual(j.lugares.map((l) => l[0]), ['a']);
  assert.equal(j.total, 1);
  assert.deepEqual(j.lugares[0], ['a', 'Bar Novo da Esquina', 'bar', -46.69, -23.561]);
});

test('arquivo leva atribuição e link da licença (CDLA exige o texto junto dos dados)', () => {
  const j = toBaseJson({ rows: [] }, { release: REL });
  assert.equal(j.fonte.atribuicao, '© Overture Maps Foundation');
  assert.match(j.fonte.texto_da_licenca, /cdla\.dev/);
  assert.equal(j.fonte.release, REL);
});
