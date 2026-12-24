/**
 * E1 · Camada de base do mapa: milhares de lugares importados desenhados pela GPU (MapLibre, fonte GeoJSON com
 * agrupamento), e não como elementos HTML. Sem React e sem MapLibre aqui: o mapa web, o laboratório e os testes
 * (scripts/baseLayer.test.mjs) leem daqui.
 *
 * Regras (vêm do pinSpec do D0):
 *  - Só o nível `base` entra nesta camada e só ele agrupa. `live` e `known` continuam como pins próprios por cima.
 *  - Um ponto de base a menos de SHADOW_M de um lugar ao vivo ou conhecido NÃO entra na fonte: assim nenhum grupo
 *    se forma em cima de um lugar com relato, e o mesmo lugar nunca aparece duas vezes.
 *  - Base é discreta: ponto de 7 px, sem glifo, nome só a partir do zoom 16.
 */

export type BasePlace = {
  id: string;
  name: string;
  /** Categoria segundo a FONTE importada (ainda não confirmada pela galera). */
  kind: string;
  lon: number;
  lat: number;
};

export type Anchor = { id: string; lon: number; lat: number };

/** Raio em que um ponto de base some por estar colado a um pin ao vivo ou conhecido. */
export const SHADOW_M = 35;

/** Iguais ao pinSpec do nível `base` (o teste confere; aqui sem import para rodar no Node sem bundler). */
export const BASE_LAYER = {
  pointRadius: 3.5,
  labelMinZoom: 16,
  /** Acima disso não agrupa mais (de perto, cada lugar aparece). */
  clusterMaxZoom: 15,
  clusterRadius: 44,
} as const;

/** Distância aproximada em metros (equiretangular: suficiente para dezenas de metros). */
export function meters(aLon: number, aLat: number, bLon: number, bLat: number): number {
  const x = ((bLon - aLon) * Math.PI) / 180 * Math.cos((((aLat + bLat) / 2) * Math.PI) / 180);
  const y = ((bLat - aLat) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

/**
 * Pontos de base que podem ir para a camada agrupável: tira os que ficam colados a um pin ao vivo/conhecido.
 * Grade de ~70 m para não comparar todos com todos (9.000 × 300 em poucos ms).
 */
export function visibleBase(base: readonly BasePlace[], anchors: readonly Anchor[], shadowM = SHADOW_M): BasePlace[] {
  if (!anchors.length) return base.slice();
  const cell = 0.0007; // ~70 m
  const grid = new Map<string, Anchor[]>();
  const key = (lon: number, lat: number) => `${Math.floor(lon / cell)}:${Math.floor(lat / cell)}`;
  for (const a of anchors) {
    const k = key(a.lon, a.lat);
    const l = grid.get(k);
    if (l) l.push(a);
    else grid.set(k, [a]);
  }
  return base.filter((p) => {
    const cx = Math.floor(p.lon / cell), cy = Math.floor(p.lat / cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const a of grid.get(`${cx + dx}:${cy + dy}`) ?? []) if (meters(p.lon, p.lat, a.lon, a.lat) < shadowM) return false;
      }
    }
    return true;
  });
}

export function toGeoJSON(base: readonly BasePlace[]): GeoJSON.FeatureCollection<GeoJSON.Point, { id: string; name: string; kind: string }> {
  return {
    type: 'FeatureCollection',
    features: base.map((p) => ({
      type: 'Feature',
      properties: { id: p.id, name: p.name, kind: p.kind },
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
    })),
  };
}

/**
 * Laboratório (só Preview/local): lugares sintéticos com a distribuição da noite de São Paulo — concentrados nos
 * eixos onde a medição B1 achou mais bares (centro expandido), e rarefeitos na periferia. Determinístico pela semente.
 * NÃO são lugares reais: servem só para medir desempenho com 1.000 a 9.000 pontos.
 */
export function synthBase(n: number, seed = 7): BasePlace[] {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  // [lon, lat, peso, espalhamento em graus]: Pinheiros, Vila Madalena, Augusta/Consolação, Centro, Bela Vista, Itaim,
  // Vila Mariana, Moema, Tatuapé, Santana, Lapa, Butantã
  const hubs: [number, number, number, number][] = [
    [-46.684, -23.566, 14, 0.008], [-46.690, -23.553, 12, 0.007], [-46.655, -23.556, 14, 0.006], [-46.639, -23.544, 10, 0.007],
    [-46.645, -23.561, 8, 0.006], [-46.677, -23.585, 8, 0.008], [-46.637, -23.589, 6, 0.009], [-46.663, -23.603, 6, 0.009],
    [-46.573, -23.539, 5, 0.012], [-46.627, -23.502, 4, 0.012], [-46.703, -23.526, 4, 0.010], [-46.725, -23.571, 3, 0.012],
  ];
  const total = hubs.reduce((a, h) => a + h[2], 0) + 10; // +10: periferia espalhada
  const kinds = ['bar', 'bar', 'bar', 'bar', 'bar', 'bar', 'bar', 'balada', 'musica_ao_vivo', 'musica_ao_vivo', 'casa_de_show'];
  const out: BasePlace[] = [];
  for (let i = 0; i < n; i++) {
    let r = rnd() * total;
    let lon: number, lat: number;
    const h = hubs.find((x) => (r -= x[2]) < 0);
    if (h) { lon = h[0] + gauss() * h[3]; lat = h[1] + gauss() * h[3]; }
    else { lon = -46.75 + rnd() * 0.32; lat = -23.70 + rnd() * 0.25; }
    out.push({ id: `lab-${seed}-${i}`, name: `Lugar teste ${i + 1}`, kind: kinds[Math.floor(rnd() * kinds.length)] ?? 'bar', lon, lat });
  }
  return out;
}
