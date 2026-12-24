/**
 * R1.1 · Evita consultar o servidor de novo a cada arraste pequeno.
 * A consulta já pede uma área 20% maior que a tela. Se a tela nova ainda cabe nessa área, com os mesmos filtros,
 * a resposta anterior serve, desde que:
 *  - seja recente (REUSE_MS): o "agora" muda, então não se guarda por muito tempo;
 *  - não tenha batido no limite do servidor (LIMIT): resposta cortada pode esconder lugares da área menor.
 * Atualizações periódicas, voltar ao app e relato novo sempre consultam (force).
 * Sem React: os testes leem daqui (scripts/area-cache.test.mjs).
 */
export type Bounds = { north: number; south: number; east: number; west: number };
export type AreaQuery = { bounds: Bounds; chip: string | null; query: string; originKey: string };
export type AreaResult = AreaQuery & { at: number; count: number };

export const REUSE_MS = 45_000;
/** Mesmo limite padrão de venues_live_in_bounds (p_limit 150). */
export const LIMIT = 150;

export function contains(outer: Bounds, inner: Bounds) {
  return inner.north <= outer.north && inner.south >= outer.south && inner.east <= outer.east && inner.west >= outer.west;
}

/** Origem arredondada (~1 km): andar alguns metros não refaz a consulta; a distância mostrada usa a posição atual. */
export function originKey(o: { latitude: number; longitude: number } | null) {
  return o ? `${o.latitude.toFixed(2)},${o.longitude.toFixed(2)}` : '-';
}

export function canReuse(prev: AreaResult | null, viewport: Bounds, next: Omit<AreaQuery, 'bounds'>, now = Date.now()) {
  if (!prev) return false;
  if (now - prev.at > REUSE_MS || now < prev.at) return false;
  if (prev.count >= LIMIT) return false;
  if (prev.chip !== next.chip || prev.query !== next.query || prev.originKey !== next.originKey) return false;
  return contains(prev.bounds, viewport);
}
