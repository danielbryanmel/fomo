// B2b · Prepara a importação do piloto (Overture → private.base_places) com deduplicação ANTES de gravar.
// Puro: recebe as linhas do Overture e os lugares curados e devolve { rows, sources, report, sql }.
// Uso (quando houver o arquivo do piloto):
//   node scripts/places/import-pilot.mjs piloto.jsonl venues.json saida/   → saida/importar.sql e saida/relatorio.json
// O SQL roda numa transação só e confere que os lugares curados não mudaram; o rollback é apagar o lote.
import { randomUUID } from 'node:crypto';

/** Categoria do Overture → tipo do FOMO. Restaurantes ficam fora nesta fase. */
export const KIND = {
  bar: 'bar', brewery: 'bar', lounge: 'bar', alcoholic_beverage_venue: 'bar', cocktail_bar: 'bar', wine_bar: 'bar',
  beer_bar: 'bar', sports_bar: 'bar', pub: 'pub',
  dance_club: 'balada', nightlife_venue: 'balada', night_club: 'balada', karaoke: 'balada',
  music_venue: 'musica_ao_vivo', jazz_and_blues: 'musica_ao_vivo',
  performing_arts_venue: 'casa_de_show', comedy_club: 'casa_de_show',
};
const LICENSES = new Set(['CDLA-Permissive-2.0', 'Apache-2.0', 'CC0-1.0']);
// Caixa do município de São Paulo (com folga): coordenada fora dela é suspeita.
const SP = { xmin: -46.83, xmax: -46.36, ymin: -24.01, ymax: -23.35 };
const STOP = new Set(['bar', 'bares', 'pub', 'o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'the', 'and', 'restaurante',
  'choperia', 'lanchonete', 'ltda', 'me', 'eireli', 'epp', 'sp', 'sao', 'paulo', 'club', 'clube']);

export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, ' ').trim();
export const tokens = (s) => new Set(norm(s).split(' ').filter((t) => t && !STOP.has(t)));

/** Jaccard dos termos que importam (sem "bar", "pub", artigos...). 1 = mesmos termos. */
export function jaccard(a, b) {
  const ta = tokens(a), tb = tokens(b);
  if (!ta.size || !tb.size) return norm(a) && norm(a) === norm(b) ? 1 : 0;
  const inter = [...ta].filter((t) => tb.has(t)).length;
  return inter / (ta.size + tb.size - inter);
}

/** Semelhança de nomes 0..1: igualdade normalizada, contenção ou Jaccard dos termos que importam. */
export function nameSim(a, b) {
  const na = norm(a), nb = norm(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = tokens(a), tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  const inter = [...ta].filter((t) => tb.has(t)).length;
  const jac = inter / (ta.size + tb.size - inter);
  const contains = inter === Math.min(ta.size, tb.size) ? 0.85 : 0;
  return Math.max(jac, contains);
}

/** Distância em metros (haversine). */
export function meters(lat1, lon1, lat2, lon2) {
  const R = 6371008.8, r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const firstAddr = (r) => (Array.isArray(r.enderecos) && r.enderecos[0]) || {};
const arr = (x) => (Array.isArray(x) ? x.filter((v) => typeof v === 'string' && v.trim()).slice(0, 10) : []);

/** Regras de qualidade: viram review_flags; "needs_review" quando alguma é grave. */
export function qualityFlags(r) {
  const f = [];
  const a = firstAddr(r);
  if (!a.freeform) f.push('sem_endereco');
  if (!(r.lon >= SP.xmin && r.lon <= SP.xmax && r.lat >= SP.ymin && r.lat <= SP.ymax)) f.push('coordenada_fora_de_sp');
  if (norm(r.nome).length < 3) f.push('nome_curto');
  if (/\b(ltda|eireli|epp)\b/.test(norm(r.nome)) || /\d{2}\.?\d{3}\.?\d{3}/.test(r.nome ?? '')) f.push('nome_de_empresa');
  if (r.nome && r.nome === r.nome.toUpperCase() && /[A-Z]{4}/.test(r.nome)) f.push('nome_em_maiusculas');
  if (NAO_NOTURNO.test(norm(r.nome)) && !NOTURNO.test(norm(r.nome))) f.push('nome_nao_noturno');
  if (r.cat === 'music_venue') f.push('confirmar_musica_ao_vivo');
  if (r.cat === 'nightlife_venue' || r.cat === 'alcoholic_beverage_venue') f.push('categoria_generica');
  if (r.confidence < 0.7) f.push('confianca_baixa');
  if (!arr(r.sites).length && !arr(r.telefones).length && !arr(r.redes).length) f.push('sem_contato');
  const lic = (r.fontes ?? []).map((s) => s.license);
  if (!lic.length) f.push('sem_fonte');
  if (lic.some((l) => !LICENSES.has(l))) f.push('licenca_nao_permitida');
  return f;
}
const GRAVE = new Set(['coordenada_fora_de_sp', 'nome_curto', 'nome_de_empresa', 'nome_nao_noturno', 'licenca_nao_permitida', 'sem_fonte']);
// B3 (revisão do centro, 24/12): ~10% dos candidatos centrais não eram lugar de noite (lanchonete, agência, chaveiro, órgão
// público, escola...). Nome desse tipo SEM nenhuma palavra de noite vai para revisão humana, não para o mapa.
// Adega, tabacaria e espetaria NÃO entram aqui: na periferia de SP são, muitas vezes, o rolê de verdade.
export const NAO_NOTURNO = /\b(lanchonete|lanches|restaurante|mercado|minimercado|supermercado|padaria|panificadora|igreja|escola|faculdade|academia|associacao|treinamentos?|chaveiro|agencia|travel|turismo|hotel|motel|coral|consultoria|advocacia|clinica|farmacia|oficina|estacionamento|lava rapido|auto pecas|sucos?)\b/;
export const NOTURNO = /\b(bar|boteco|botequim|pub|chopp|chope|choperia|cervejaria|cerveja|beer|club|clube|balada|samba|pagode|lounge|drinks?|karaoke|videoke|rock|jazz|forro|disco|danceteria|music|musica|show|night)\b/;

/**
 * Deduplica e classifica. Regras (ordem):
 *  1. licença fora da lista ou sem fonte → não é gravado (só o ID externo vai para o relatório);
 *  2. curado até 150 m com os mesmos termos no nome, ou até 40 m com Jaccard >= 0,75 → duplicate_curated
 *     (liga ao lugar curado; não o altera);
 *  3. curado até 150 m com nome parecido (>= 0,35, inclusive nome contido no outro) → needs_review;
 *  4. outro candidato a ≤ 60 m com nome ≥ 0,85 → duplicate_internal do de maior confiança;
 *  5. regra de qualidade grave → needs_review; senão candidate.
 */
export function classify(overture, venues, { release, batchId = randomUUID(), idFor = () => randomUUID() } = {}) {
  const rows = [], sources = [], excluded = [];
  const seen = new Map(); // external_id → row (o mesmo id duas vezes no arquivo)
  const cep = (v) => { if (!v) return null; const m = String(v).match(/\d{5}-?\d{3}/); return m ? m[0] : String(v).length <= 20 ? String(v) : null; };
  const sorted = [...overture].sort((a, b) => b.confidence - a.confidence || String(a.id).localeCompare(String(b.id)));
  for (const r of sorted) {
    if (!KIND[r.cat]) continue; // fora do escopo desta fase (ex.: restaurante)
    if (seen.has(r.id)) continue;
    const a = firstAddr(r);
    const flags = qualityFlags(r);
    const row = {
      id: idFor(r.id), batch_id: batchId, provider: 'overture', external_id: r.id, name: String(r.nome ?? '').slice(0, 200),
      source_category: r.cat, fomo_kind: KIND[r.cat], confidence: Number(r.confidence.toFixed(4)), latitude: r.lat, longitude: r.lon,
      address: a.freeform ? String(a.freeform).slice(0, 300) : null, locality: a.locality ? String(a.locality).slice(0, 120) : null,
      // CEP: o Overture às vezes junta vários; fica o primeiro no formato brasileiro, ou nada (nunca derruba a importação)
      postcode: cep(a.postcode),
      websites: arr(r.sites), phones: arr(r.telefones), socials: arr(r.redes), release, last_seen_release: release,
      status: 'candidate', matched_venue_id: null, duplicate_of: null, match_score: null, match_reason: null, review_flags: flags,
    };
    if (flags.includes('licenca_nao_permitida') || flags.includes('sem_fonte')) {
      // Nada deste registro é gravado (nem nome nem coordenada): só o ID externo entra no relatório.
      excluded.push({ external_id: r.id, motivo: flags.includes('sem_fonte') ? 'sem fonte' : 'licença não permitida' });
      seen.set(r.id, null);
      continue;
    } else {
      let best = null;
      for (const v of venues) {
        const d = meters(r.lat, r.lon, v.latitude, v.longitude);
        if (d > 150) continue;
        const s = nameSim(r.nome, v.name);
        if (!best || s - d / 1000 > best.s - best.d / 1000) best = { v, d, s };
      }
      // Junção automática só com os MESMOS termos (Jaccard 1) até 150 m, ou quase iguais (>= 0,75) até 40 m.
      // Nome contido no outro ("Sirène Beco do Batman" x "Beco do Batman") vai para revisão: pode ser outro lugar no mesmo ponto.
      const jac = best ? jaccard(r.nome, best.v.name) : 0;
      if (best && ((best.d <= 150 && jac === 1) || (best.d <= 40 && jac >= 0.75))) {
        Object.assign(row, { status: 'duplicate_curated', matched_venue_id: best.v.id, match_score: Number(best.s.toFixed(4)),
          match_reason: `curado "${best.v.name}" a ${Math.round(best.d)} m, nome ${best.s.toFixed(2)}` });
      } else if (best && best.s >= 0.35) {
        Object.assign(row, { status: 'needs_review', match_score: Number(best.s.toFixed(4)),
          match_reason: `talvez seja o curado "${best.v.name}" (${Math.round(best.d)} m, nome ${best.s.toFixed(2)})` });
        row.review_flags = [...flags, 'possivel_duplicata_curado'];
      } else {
        const twin = rows.find((o) => o.status !== 'rejected' && o.status !== 'duplicate_internal'
          && meters(r.lat, r.lon, o.latitude, o.longitude) <= 60 && nameSim(r.nome, o.name) >= 0.85);
        if (twin) {
          Object.assign(row, { status: 'duplicate_internal', duplicate_of: twin.id, match_score: Number(nameSim(r.nome, twin.name).toFixed(4)),
            match_reason: `mesmo lugar que ${twin.external_id} (${Math.round(meters(r.lat, r.lon, twin.latitude, twin.longitude))} m)` });
        } else if (flags.some((x) => GRAVE.has(x))) {
          row.status = 'needs_review';
        }
      }
    }
    seen.set(r.id, row);
    rows.push(row);
    for (const s of r.fontes ?? []) {
      if (!LICENSES.has(s.license)) continue; // fonte não permitida nunca é gravada
      sources.push({ base_place_id: row.id, dataset: String(s.dataset ?? '?'), record_id: s.record_id ?? null,
        property: s.property ?? '', license: s.license, source_update_time: s.update_time ?? null });
    }
  }
  // sem chave repetida (base_place_id, dataset, property)
  const uniq = new Map(sources.map((s) => [`${s.base_place_id}|${s.dataset}|${s.property}`, s]));
  return { batchId, rows, sources: [...uniq.values()], excluded, report: { ...report(rows, venues), excluidos_por_licenca: excluded } };
}

export function report(rows, venues) {
  const by = (k) => rows.reduce((m, r) => ((m[r[k]] = (m[r[k]] ?? 0) + 1), m), {});
  const flags = {};
  for (const r of rows) for (const f of r.review_flags) flags[f] = (flags[f] ?? 0) + 1;
  const matched = new Set(rows.filter((r) => r.matched_venue_id).map((r) => r.matched_venue_id));
  return {
    total: rows.length, status: by('status'), tipo: by('fomo_kind'), categoria_overture: by('source_category'), sinais: flags,
    curados_encontrados_na_base: matched.size, curados_total: venues.length,
    curados_sem_par: venues.filter((v) => !matched.has(v.id)).map((v) => v.name),
    pares_com_curados: rows.filter((r) => r.matched_venue_id).map((r) => r.match_reason + ` ← "${r.name}"`),
    amostra_revisao: rows.filter((r) => r.status === 'needs_review').slice(0, 15)
      .map((r) => `${r.name} [${r.source_category}] ${r.review_flags.join(', ')}${r.match_reason ? ' · ' + r.match_reason : ''}`),
    duplicatas_internas: rows.filter((r) => r.status === 'duplicate_internal').length,
    fora_de_sp: rows.filter((r) => r.review_flags.includes('coordenada_fora_de_sp')).length,
  };
}

const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const qa = (a) => `array[${a.map(q).join(',')}]::text[]`;

/** SQL de importação: uma transação, confere 69 curados antes e depois e o número de linhas gravadas. */
export function toSql({ batchId, rows, sources }, { release, scope, filter, venuesCount }) {
  const L = ['begin;',
    `do $$ begin if (select count(*) from public.venues) <> ${venuesCount} then raise exception 'curados mudaram antes da importação'; end if; end $$;`,
    `insert into private.place_import_batches (id, provider, release, scope, filter, attribution, row_count) values (${q(batchId)}, 'overture', ${q(release)}, ${q(scope)}, ${q(JSON.stringify(filter))}::jsonb, ${q('© Overture Maps Foundation, overturemaps.org. Fontes por registro em private.base_place_sources (CDLA-Permissive-2.0, Apache-2.0).')}, ${rows.length});`];
  // inserir na ordem: primeiro quem não aponta para outro (duplicate_of referencia linha já gravada)
  const ordered = [...rows.filter((r) => !r.duplicate_of), ...rows.filter((r) => r.duplicate_of)];
  for (let i = 0; i < ordered.length; i += 200) {
    L.push('insert into private.base_places (id, batch_id, provider, external_id, name, source_category, fomo_kind, confidence, latitude, longitude, address, locality, postcode, websites, phones, socials, release, last_seen_release, status, matched_venue_id, duplicate_of, match_score, match_reason, review_flags) values');
    L.push(ordered.slice(i, i + 200).map((r) => `(${[q(r.id), q(r.batch_id), q(r.provider), q(r.external_id), q(r.name), q(r.source_category), q(r.fomo_kind),
      r.confidence, r.latitude, r.longitude, q(r.address), q(r.locality), q(r.postcode), qa(r.websites), qa(r.phones), qa(r.socials),
      q(r.release), q(r.last_seen_release), q(r.status), q(r.matched_venue_id), q(r.duplicate_of), r.match_score ?? 'null', q(r.match_reason), qa(r.review_flags)].join(',')})`).join(',\n') + ';');
  }
  for (let i = 0; i < sources.length; i += 500) {
    L.push('insert into private.base_place_sources (base_place_id, dataset, record_id, property, license, source_update_time) values');
    L.push(sources.slice(i, i + 500).map((s) => `(${[q(s.base_place_id), q(s.dataset), q(s.record_id), q(s.property), q(s.license), q(s.source_update_time)].join(',')})`).join(',\n') + ';');
  }
  L.push(`do $$ begin
  if (select count(*) from public.venues) <> ${venuesCount} then raise exception 'curados mudaram durante a importação'; end if;
  if (select count(*) from private.base_places where batch_id = ${q(batchId)}) <> ${rows.length} then raise exception 'contagem de lugares diferente'; end if;
  if (select count(*) from private.base_place_sources s join private.base_places b on b.id = s.base_place_id where b.batch_id = ${q(batchId)}) <> ${sources.length} then raise exception 'contagem de fontes diferente'; end if;
end $$;`, 'commit;');
  return L.join('\n');
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { readFileSync, writeFileSync, mkdirSync } = await import('node:fs');
  const [, , jsonl, venuesFile, out = 'saida'] = process.argv;
  const ov = readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const venues = JSON.parse(readFileSync(venuesFile, 'utf8'));
  const release = ov[0]?.release;
  const res = classify(ov, venues, { release });
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/importar.sql`, toSql(res, { release, scope: 'sp-centro-expandido', filter: { categorias: Object.keys(KIND), confianca_min: 0.6, caixa: [-46.75, -23.62, -46.6, -23.52] }, venuesCount: venues.length }));
  writeFileSync(`${out}/relatorio.json`, JSON.stringify(res.report, null, 1));
  console.log(JSON.stringify(res.report, null, 1));
}
