// B3 · public/lugares/base.json da CIDADE a partir do pipeline (mesma classificação que vai para o banco) + revisão humana.
//
//   node scripts/places/base-cidade.mjs cidade.jsonl curados.json revisao-centro.json saida/base.json
//
// Regras (decisões do dono, 24/12):
//  - entra só candidato limpo ou aprovado na revisão; fora: duplicatas, "para revisão", rejeitados;
//  - categoria duvidosa NÃO vira categoria definitiva: música ao vivo vinda da fonte vira "lugar" (o app mostra
//    "Lugar · segundo a base") até alguém confirmar na revisão;
//  - nome exibido normalizado (NFKC: letras "estilizadas" e de largura dupla viram texto comum; espaços colapsados);
//  - nada de endereço, telefone ou site: só [id, nome, tipo, lon, lat] — o mínimo que o mapa usa;
//  - crédito obrigatório da Overture e link da licença dentro do próprio arquivo.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { runPipeline } from './pipeline.mjs';

export const displayName = (s) => String(s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();

/** Tipo que o mapa mostra: só o que a fonte afirma com segurança. `lugar` = sem categoria (rótulo neutro no app). */
export function displayKind(row, decision) {
  if (decision?.tipo) return decision.tipo;
  if (row.fomo_kind === 'musica_ao_vivo') return 'lugar';
  return row.fomo_kind;
}

export function buildBase(res, review = { decisoes: {} }, { release }) {
  const dec = review.decisoes ?? {};
  const out = [];
  const conta = { candidatos: 0, aprovados_na_revisao: 0, rejeitados_na_revisao: 0, fora_por_estado: 0, musica_neutralizada: 0 };
  for (const r of res.rows) {
    const d = dec[r.external_id];
    if (d?.decisao === 'rejected') { conta.rejeitados_na_revisao++; continue; }
    const aprovado = d?.decisao === 'approved';
    if (r.status !== 'candidate' && !(aprovado && r.status === 'needs_review')) { conta.fora_por_estado++; continue; }
    if (aprovado) conta.aprovados_na_revisao++; else conta.candidatos++;
    const kind = displayKind(r, d);
    if (r.fomo_kind === 'musica_ao_vivo' && kind === 'lugar') conta.musica_neutralizada++;
    out.push([r.external_id, displayName(r.name), kind, Number(r.longitude.toFixed(6)), Number(r.latitude.toFixed(6))]);
  }
  out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return {
    json: {
      versao: 2,
      fonte: { provedor: 'Overture Maps Foundation', release, licencas: ['CDLA-Permissive-2.0', 'Apache-2.0', 'CC0-1.0'],
        texto_da_licenca: 'https://cdla.dev/permissive-2-0/', atribuicao: '© Overture Maps Foundation' },
      revisao: { versao: review.versao ?? null, decisoes: Object.keys(dec).length },
      total: out.length,
      lugares: out,
    },
    conta,
  };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [jsonl, curatedFile, reviewFile, outFile] = process.argv.slice(2);
  if (!jsonl || !curatedFile || !reviewFile || !outFile) { console.error('uso: base-cidade.mjs cidade.jsonl curados.json revisao.json saida.json'); process.exit(1); }
  const ov = readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const release = ov[0]?.release;
  const res = runPipeline(ov, JSON.parse(readFileSync(curatedFile, 'utf8')), { release, scope: 'sp-cidade' });
  const { json, conta } = buildBase(res, JSON.parse(readFileSync(reviewFile, 'utf8')), { release });
  mkdirSync(dirname(outFile), { recursive: true });
  const text = JSON.stringify(json);
  writeFileSync(outFile, text);
  // só agregados na saída (vai para log e comentário público)
  console.log(JSON.stringify({ total: json.total, bytes: Buffer.byteLength(text), ...conta, tipos: json.lugares.reduce((m, l) => ((m[l[2]] = (m[l[2]] ?? 0) + 1), m), {}) }));
}

/**
 * SQL que grava a revisão humana no banco (fomo-dev) depois da importação. Idempotente; só toca em lugar que ainda
 * pode ser decidido (nunca em duplicata nem promovido); tipo novo só se a revisão disser. Sem nome nenhum no SQL.
 */
export function reviewSql(review, { provider = 'overture' } = {}) {
  const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
  const KINDS = new Set(['bar', 'balada', 'pub', 'casa_de_show', 'musica_ao_vivo']);
  const L = ['begin;'];
  for (const [ext, d] of Object.entries(review.decisoes ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!['approved', 'rejected'].includes(d.decisao)) throw new Error(`decisão inválida para ${ext}`);
    if (d.tipo && !KINDS.has(d.tipo)) throw new Error(`tipo inválido para ${ext}`);
    L.push(`update private.base_places set status = ${q(d.decisao)}, reviewed_at = coalesce(reviewed_at, now()),` +
      ` review_note = ${q(`revisão ${review.versao ?? ''} · ${d.motivo ?? ''}`.slice(0, 280))}${d.tipo ? `, fomo_kind = ${q(d.tipo)}` : ''}` +
      ` where provider = ${q(provider)} and external_id = ${q(ext)} and status in ('candidate', 'needs_review', 'approved', 'rejected');`);
  }
  L.push('commit;');
  return L.join('\n') + '\n';
}
