// B2c · Camada de base SEM banco: transforma o piloto do Overture (já deduplicado por classify) em
// public/lugares/base.json, o arquivo estático que o mapa já lê (src/features/map/useBasePlaces.ts).
// Zero migração, zero custo: o arquivo vai junto com o build. Lugar da base NÃO recebe relato (isso continua só
// para os curados) — é a camada "segundo a base", cinza, que o E1/E2 já desenham na GPU.
//
// Uso (quando houver o arquivo do piloto, ver docs/places/importacao-overture.md):
//   node scripts/places/base-json.mjs piloto.jsonl scripts/places/curados-fomo-dev.json public/lugares/base.json
//
// Licença: CDLA-Permissive-2.0 exige que o texto da licença acompanhe os dados compartilhados. O JSON leva a
// atribuição e o link da licença, e o mapa deve mostrar "© Overture Maps Foundation" na atribuição.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { classify } from './import-pilot.mjs';

/** Só entra o que é candidato limpo: sem duplicata (curado ou interna), sem revisão pendente, confiança >= 0,6. */
export function toBaseJson(res, { release, minConfidence = 0.6 } = {}) {
  const ok = res.rows.filter((r) => r.status === 'candidate' && r.confidence >= minConfidence);
  return {
    versao: 1,
    fonte: { provedor: 'Overture Maps Foundation', release, licencas: ['CDLA-Permissive-2.0', 'Apache-2.0', 'CC0-1.0'],
      texto_da_licenca: 'https://cdla.dev/permissive-2-0/', atribuicao: '© Overture Maps Foundation' },
    total: ok.length,
    // formato compacto que o app já espera: [id, nome, tipo, lon, lat] (id do Overture: estável entre releases)
    lugares: ok.map((r) => [r.external_id, r.name, r.fomo_kind, Number(r.longitude.toFixed(6)), Number(r.latitude.toFixed(6))]),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [pilot, venuesFile, out, release = '2026-12-16.0'] = process.argv.slice(2);
  if (!pilot || !venuesFile || !out) { console.error('uso: node base-json.mjs piloto.jsonl curados.json saida.json [release]'); process.exit(1); }
  const overture = readFileSync(pilot, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const venues = JSON.parse(readFileSync(venuesFile, 'utf8'));
  const res = classify(overture, venues, { release });
  const json = toBaseJson(res, { release });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(json));
  console.log(JSON.stringify({ entrada: overture.length, classificados: res.rows.length, na_base: json.total, status: res.report.status }, null, 1));
}
