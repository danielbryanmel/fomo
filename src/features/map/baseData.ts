// Base de lugares: leitura segura do /lugares/base.json e busca local (sem servidor).
// Sem imports com alias: o arquivo roda direto no Node (testes em scripts/base-busca.test.mjs).

export type BaseRow = { id: string; name: string; kind: string; lon: number; lat: number };

/** Tipos que o mapa sabe desenhar; qualquer outro vira "lugar" (rótulo neutro "Lugar · segundo a base"). */
export const BASE_KINDS = new Set(['bar', 'balada', 'pub', 'casa_de_show', 'musica_ao_vivo', 'samba', 'lugar']);
/** Caixa larga da Grande SP: o que cair fora é erro de dado, não lugar. */
const BOX = { south: -24.1, north: -23.2, west: -47.0, east: -46.2 };
export const BASE_MAX = 20000;

/**
 * Valida o arquivo inteiro: linha quebrada (id vazio, nome vazio, coordenada inválida ou fora de SP, id repetido) é
 * descartada em vez de ir para o mapa. Nunca lança erro: arquivo inválido = base vazia (o mapa segue só com os curados).
 */
export function parseBase(json: unknown): { places: BaseRow[]; dropped: number } {
  const rows = (json as { lugares?: unknown } | null)?.lugares;
  if (!Array.isArray(rows)) return { places: [], dropped: 0 };
  const seen = new Set<string>();
  const places: BaseRow[] = [];
  let dropped = 0;
  for (const r of rows) {
    if (places.length >= BASE_MAX) { dropped++; continue; }
    if (!Array.isArray(r) || r.length < 5) { dropped++; continue; }
    const [id, rawName, rawKind, lon, lat] = r as unknown[];
    const name = typeof rawName === 'string' ? rawName.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    if (typeof id !== 'string' || !id || seen.has(id) || !name || typeof lon !== 'number' || typeof lat !== 'number'
      || !Number.isFinite(lon) || !Number.isFinite(lat) || lat < BOX.south || lat > BOX.north || lon < BOX.west || lon > BOX.east) {
      dropped++;
      continue;
    }
    seen.add(id);
    const kind = typeof rawKind === 'string' && BASE_KINDS.has(rawKind) ? rawKind : 'lugar';
    places.push({ id, name, kind, lon, lat });
  }
  return { places, dropped };
}

/** Sem acento, minúsculo, só letras e números separados por um espaço. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const R = 6371000;
export function distanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const x = ((b.lon - a.lon) * Math.PI) / 180 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const y = ((b.lat - a.lat) * Math.PI) / 180;
  return Math.round(Math.hypot(x, y) * R);
}

export type BaseHit = BaseRow & { distanceM: number | null; score: number };

/**
 * Busca por nome na base, sem servidor. Pontuação: nome começa com a busca (3) > todas as palavras da busca começam
 * palavras do nome (2) > a busca aparece no meio do nome (1). Empate: mais perto do ponto de referência (centro do mapa
 * ou sua localização), depois ordem alfabética. Menos de 2 letras: nada (evita listar milhares).
 * `excludeNames`: nomes já mostrados como lugar curado (não repete o mesmo lugar duas vezes na lista).
 */
export function searchBase(
  places: readonly BaseRow[], query: string, ref: { lat: number; lon: number } | null, limit = 20,
  excludeNames: readonly string[] = [],
): BaseHit[] {
  const q = fold(query);
  if (q.length < 2) return [];
  const words = q.split(' ');
  const skip = new Set(excludeNames.map(fold));
  const hits: BaseHit[] = [];
  for (const p of places) {
    const n = fold(p.name);
    if (skip.has(n)) continue;
    let score = 0;
    if (n.startsWith(q)) score = 3;
    else {
      const nw = n.split(' ');
      if (words.every((w) => nw.some((x) => x.startsWith(w)))) score = 2;
      else if (n.includes(q)) score = 1;
    }
    if (!score) continue;
    hits.push({ ...p, score, distanceM: ref ? distanceM(ref, p) : null });
  }
  hits.sort((a, b) => b.score - a.score || (a.distanceM ?? 0) - (b.distanceM ?? 0) || a.name.localeCompare(b.name, 'pt-BR'));
  return hits.slice(0, Math.max(0, limit));
}
