// B3 · Pipeline de importação da base de lugares (Overture → staging privado), reproduzível e IDEMPOTENTE.
//
//   node scripts/places/pipeline.mjs <candidatos.jsonl> <curados.json> <saida/> [escopo]
//
// Entrada: JSONL no formato de pilot_rows.py / city_extract.py (um lugar do Overture por linha).
// Saída:   saida/importar.sql (upsert numa transação), saida/relatorio.json e saida/relatorio.md.
//
// Garantias (testadas em pipeline.test.mjs e no banco, PGlite e PostgreSQL 17):
//  - ID de cada lugar = UUID derivado de (provedor, id externo): rodar de novo gera os MESMOS IDs;
//  - o SQL faz upsert por (provedor, id externo) e por (provedor, release, escopo): rodar duas vezes não duplica nada;
//  - decisão humana não é sobrescrita: lugar já 'approved', 'rejected' ou 'promoted' só tem "visto pela última vez" atualizado;
//  - nada vai para public.venues (os 69 curados são conferidos antes e depois);
//  - proveniência: fontes por registro, só licenças permitidas; registro com fonte de licença não permitida não é gravado.
import { createHash } from 'node:crypto';
import { classify, KIND, meters, norm } from './import-pilot.mjs';

/** UUID estável (formato v5, SHA-1) a partir de um texto. */
export function stableUuid(text) {
  const h = createHash('sha1').update(`fomo:${text}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
export const placeId = (provider, externalId) => stableUuid(`${provider}:${externalId}`);
export const batchIdOf = (provider, release, scope) => stableUuid(`batch:${provider}:${release}:${scope}`);

/**
 * Região para revisão humana, SÓ com dados nossos (sem polígonos ODbL): o bairro do lugar curado mais perto até 1,2 km;
 * senão, a zona pelo rumo a partir da Sé (Centro até 3 km). É "região aproximada", não endereço oficial.
 */
const SE = { lat: -23.5505, lon: -46.6333 };
export function regionOf(lat, lon, curated) {
  let best = null;
  for (const v of curated) {
    if (!v.neighborhood) continue;
    const d = meters(lat, lon, v.latitude, v.longitude);
    if (d <= 1200 && (!best || d < best.d)) best = { d, n: v.neighborhood };
  }
  if (best) return best.n;
  const d = meters(lat, lon, SE.lat, SE.lon);
  if (d <= 3000) return 'Centro (aprox.)';
  const ang = (Math.atan2(lat - SE.lat, (lon - SE.lon) * Math.cos((SE.lat * Math.PI) / 180)) * 180) / Math.PI; // 0 = leste, 90 = norte
  if (ang >= 45 && ang < 135) return 'Zona Norte (aprox.)';
  if (ang >= -45 && ang < 45) return 'Zona Leste (aprox.)';
  if (ang >= -135 && ang < -45) return 'Zona Sul (aprox.)';
  return 'Zona Oeste (aprox.)';
}

/**
 * Etiquetas SUGERIDAS (as que já existem no FOMO: samba, musica_ao_vivo, rooftops). Só sugestão para a revisão:
 * nome ou categoria do Overture. Nunca viram etiqueta oficial sem confirmação.
 */
export function suggestedTags(name, cat) {
  const n = norm(name);
  const t = new Set();
  if (/\b(samba|pagode|roda de samba|gafieira|choro)\b/.test(n)) t.add('samba');
  if (/\b(rooftop|roof top|terraco|cobertura|sky ?bar)\b/.test(n)) t.add('rooftops');
  if (cat === 'music_venue' || cat === 'jazz_and_blues' || /\b(ao vivo|live music|jazz|blues)\b/.test(n)) t.add('musica_ao_vivo');
  return [...t].sort();
}

/** Roda a classificação com IDs estáveis e acrescenta região e etiquetas sugeridas. */
export function runPipeline(overture, curated, { release, scope }) {
  const batchId = batchIdOf('overture', release, scope);
  const res = classify(overture, curated, { release, batchId, idFor: (ext) => placeId('overture', ext) });
  const cat = new Map(overture.map((r) => [r.id, r.cat]));
  for (const r of res.rows) {
    r.region = regionOf(r.latitude, r.longitude, curated);
    r.suggested_tags = suggestedTags(r.name, cat.get(r.external_id));
  }
  return { ...res, report: fullReport(res, curated, { release, scope, input: overture.length }) };
}

const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const qa = (a) => `array[${(a ?? []).map(q).join(',')}]::text[]`;

/**
 * SQL idempotente. Uma transação; aborta se os curados mudarem; upsert por chave natural; preserva decisão humana.
 * Requer as migrações 20261224000100_base_places e 20261226000100_base_places_revisao.
 */
export function toIdempotentSql({ batchId, rows, sources }, { release, scope, filter, venuesCount }) {
  const L = ['begin;',
    `do $$ begin if (select count(*) from public.venues) <> ${venuesCount} then raise exception 'curados mudaram antes da importação'; end if; end $$;`,
    `insert into private.place_import_batches (id, provider, release, scope, filter, attribution, row_count) values (${q(batchId)}, 'overture', ${q(release)}, ${q(scope)}, ${q(JSON.stringify(filter))}::jsonb, ${q('© Overture Maps Foundation, overturemaps.org. Fontes e licenças por registro em private.base_place_sources (CDLA-Permissive-2.0, Apache-2.0, CC0-1.0).')}, ${rows.length})
on conflict (provider, release, scope) do update set row_count = excluded.row_count, filter = excluded.filter;`];
  const ordered = [...rows.filter((r) => !r.duplicate_of), ...rows.filter((r) => r.duplicate_of)];
  const cols = 'id, batch_id, provider, external_id, name, source_category, fomo_kind, confidence, latitude, longitude, address, locality, postcode, websites, phones, socials, release, last_seen_release, status, matched_venue_id, duplicate_of, match_score, match_reason, review_flags, region, suggested_tags';
  for (let i = 0; i < ordered.length; i += 200) {
    L.push(`insert into private.base_places (${cols}) values`);
    L.push(ordered.slice(i, i + 200).map((r) => `(${[q(r.id), q(r.batch_id), q(r.provider), q(r.external_id), q(r.name), q(r.source_category), q(r.fomo_kind),
      r.confidence, r.latitude, r.longitude, q(r.address), q(r.locality), q(r.postcode), qa(r.websites), qa(r.phones), qa(r.socials),
      q(r.release), q(r.last_seen_release), q(r.status), q(r.matched_venue_id), q(r.duplicate_of), r.match_score ?? 'null', q(r.match_reason),
      qa(r.review_flags), q(r.region), qa(r.suggested_tags)].join(',')})`).join(',\n'));
    // decisão humana (approved/rejected/promoted) fica; o resto acompanha o release novo
    L.push(`on conflict (provider, external_id) do update set
  last_seen_release = excluded.last_seen_release,
  name = case when private.base_places.status in ('approved','rejected','promoted') then private.base_places.name else excluded.name end,
  confidence = excluded.confidence, latitude = excluded.latitude, longitude = excluded.longitude, address = excluded.address,
  websites = excluded.websites, phones = excluded.phones, socials = excluded.socials, region = excluded.region,
  suggested_tags = excluded.suggested_tags, review_flags = excluded.review_flags,
  status = case when private.base_places.status in ('approved','rejected','promoted') then private.base_places.status else excluded.status end,
  matched_venue_id = case when private.base_places.status in ('approved','rejected','promoted') then private.base_places.matched_venue_id else excluded.matched_venue_id end,
  duplicate_of = case when private.base_places.status in ('approved','rejected','promoted') then private.base_places.duplicate_of else excluded.duplicate_of end,
  match_score = excluded.match_score, match_reason = excluded.match_reason;`);
  }
  for (let i = 0; i < sources.length; i += 500) {
    L.push('insert into private.base_place_sources (base_place_id, dataset, record_id, property, license, source_update_time) values');
    L.push(sources.slice(i, i + 500).map((s) => `(${[q(s.base_place_id), q(s.dataset), q(s.record_id), q(s.property), q(s.license), q(s.source_update_time)].join(',')})`).join(',\n'));
    L.push('on conflict (base_place_id, dataset, property) do update set record_id = excluded.record_id, license = excluded.license, source_update_time = excluded.source_update_time;');
  }
  L.push(`do $$ begin
  if (select count(*) from public.venues) <> ${venuesCount} then raise exception 'curados mudaram durante a importação'; end if;
  if (select count(*) from private.base_places where last_seen_release = ${q(release)} and external_id = any(${qa(rows.map((r) => r.external_id))})) <> ${rows.length} then raise exception 'contagem de lugares diferente'; end if;
end $$;`, 'commit;');
  return L.join('\n');
}

const tally = (rows, f) => rows.reduce((m, r) => { const k = f(r); m[k] = (m[k] ?? 0) + 1; return m; }, {});
const sortObj = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]));

/** Relatório agregado (sem dados pessoais; nomes de estabelecimentos só na amostra de revisão). */
export function fullReport({ rows, excluded }, curated, { release, scope, input }) {
  const usable = rows.filter((r) => r.status === 'candidate');
  const matched = new Set(rows.filter((r) => r.matched_venue_id).map((r) => r.matched_venue_id));
  const flags = {};
  for (const r of rows) for (const f of r.review_flags) flags[f] = (flags[f] ?? 0) + 1;
  // amostra para conferência humana: estratificada por estado (determinística: menor id primeiro)
  const pick = (st, n) => rows.filter((r) => r.status === st).sort((a, b) => a.id.localeCompare(b.id)).slice(0, n)
    .map((r) => ({ nome: r.name, tipo: r.fomo_kind, categoria: r.source_category, regiao: r.region, confianca: r.confidence,
      estado: r.status, sinais: r.review_flags, motivo: r.match_reason, etiquetas: r.suggested_tags }));
  return {
    release, escopo: scope, entrada: input, fora_do_escopo_ou_repetidos: input - rows.length - excluded.length,
    excluidos_por_licenca: excluded.length, gravaveis: rows.length,
    aproveitaveis: usable.length,
    estado: sortObj(tally(rows, (r) => r.status)),
    tipo_aproveitaveis: sortObj(tally(usable, (r) => r.fomo_kind)),
    categoria_overture: sortObj(tally(rows, (r) => r.source_category)),
    regiao_aproveitaveis: sortObj(tally(usable, (r) => r.region)),
    confianca_aproveitaveis: tally(usable, (r) => (r.confidence >= 0.8 ? '>= 0,8' : r.confidence >= 0.7 ? '0,7–0,8' : '0,6–0,7')),
    etiquetas_sugeridas: sortObj(tally(rows.flatMap((r) => r.suggested_tags.map((t) => ({ t }))), (x) => x.t)),
    sinais: sortObj(flags),
    curados: { total: curated.length, achados_na_base: matched.size, sem_par: curated.filter((v) => !matched.has(v.id)).map((v) => v.name) },
    pares_com_curados: rows.filter((r) => r.matched_venue_id).map((r) => `${r.match_reason} ← "${r.name}"`),
    duplicatas_internas: rows.filter((r) => r.status === 'duplicate_internal').length,
    amostra: [...pick('candidate', 20), ...pick('needs_review', 15), ...pick('duplicate_internal', 5)],
  };
}

export function reportMarkdown(r) {
  const t = (o) => Object.entries(o).map(([k, v]) => `| ${k} | ${v} |`).join('\n');
  return [`## Base de lugares · ${r.escopo} · Overture ${r.release}`, '',
    `Entrada: **${r.entrada}** · gravéveis: **${r.gravaveis}** · aproveitáveis (candidatos limpos): **${r.aproveitaveis}** · excluídos por licença: ${r.excluidos_por_licenca} · duplicatas internas: ${r.duplicatas_internas}`,
    `Curados achados na base: **${r.curados.achados_na_base} de ${r.curados.total}**`, '',
    '| Estado | n |\n| --- | ---: |', t(r.estado), '',
    '| Tipo (aproveitáveis) | n |\n| --- | ---: |', t(r.tipo_aproveitaveis), '',
    '| Região aproximada (aproveitáveis) | n |\n| --- | ---: |', t(r.regiao_aproveitaveis), '',
    '| Confiança (aproveitáveis) | n |\n| --- | ---: |', t(r.confianca_aproveitaveis), '',
    '| Etiqueta sugerida | n |\n| --- | ---: |', t(r.etiquetas_sugeridas), '',
    '| Sinal de qualidade | n |\n| --- | ---: |', t(r.sinais), '',
    `Curados sem par na base (${r.curados.sem_par.length}): ${r.curados.sem_par.join(' · ')}`, '',
    '### Pares com curados', ...r.pares_com_curados.map((x) => `- ${x}`), '',
    '### Amostra para conferência humana (determinística)', '| Nome | Tipo | Região | Conf. | Estado | Sinais / motivo |\n| --- | --- | --- | ---: | --- | --- |',
    ...r.amostra.map((a) => `| ${a.nome} | ${a.tipo} | ${a.regiao} | ${a.confianca} | ${a.estado} | ${[...a.sinais, a.motivo].filter(Boolean).join(', ')} |`),
  ].join('\n');
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { readFileSync, writeFileSync, mkdirSync } = await import('node:fs');
  const [, , jsonl, curatedFile, out = 'saida', scope = 'sp-cidade'] = process.argv;
  const ov = readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const curated = JSON.parse(readFileSync(curatedFile, 'utf8'));
  const release = ov[0]?.release;
  const res = runPipeline(ov, curated, { release, scope });
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/importar.sql`, toIdempotentSql(res, { release, scope, filter: { categorias: Object.keys(KIND), confianca_min: 0.6 }, venuesCount: curated.length }));
  writeFileSync(`${out}/relatorio.json`, JSON.stringify(res.report, null, 1));
  writeFileSync(`${out}/relatorio.md`, reportMarkdown(res.report));
  console.log(JSON.stringify({ entrada: res.report.entrada, gravaveis: res.report.gravaveis, aproveitaveis: res.report.aproveitaveis, estado: res.report.estado }));
}
