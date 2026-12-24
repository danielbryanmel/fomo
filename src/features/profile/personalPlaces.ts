/**
 * R6 · Perfil: "meus lugares" a partir do que a pessoa já publicou (posts com rolê). Lógica pura.
 * Não usa check-ins nem localização: só o que já é conteúdo da própria pessoa.
 */
export type PlacePoint = { key: string; name: string; latitude: number; longitude: number; visits: number; last: string };

type PostLike = { createdAt: string; experienceDate?: string | null; event: { venueName: string | null; title: string; latitude: number; longitude: number } | null };

export function placesFrom(posts: PostLike[]): PlacePoint[] {
  const m = new Map<string, PlacePoint>();
  for (const p of posts) {
    const e = p.event;
    if (!e || !Number.isFinite(e.latitude) || !Number.isFinite(e.longitude)) continue;
    const name = e.venueName ?? e.title;
    const key = name.trim().toLowerCase();
    const when = p.experienceDate ?? p.createdAt;
    const cur = m.get(key);
    if (cur) { cur.visits++; if (when > cur.last) cur.last = when; }
    else m.set(key, { key, name, latitude: e.latitude, longitude: e.longitude, visits: 1, last: when });
  }
  return [...m.values()].sort((a, b) => b.visits - a.visits || b.last.localeCompare(a.last));
}

/**
 * Projeta os pontos numa caixa (0..1), com margem, mantendo a proporção (longitude encolhida pelo cosseno da latitude).
 * Um ponto só fica no centro. Serve para o mapinha sem tiles (sem rede, sem custo, sem rastreio).
 */
export function project(points: { latitude: number; longitude: number }[], pad = 0.12): { x: number; y: number }[] {
  if (!points.length) return [];
  const k = Math.cos((points[0]!.latitude * Math.PI) / 180);
  const xs = points.map((p) => p.longitude * k), ys = points.map((p) => -p.latitude);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0) || 1;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return points.map((_, i) => ({
    x: points.length === 1 ? 0.5 : 0.5 + ((xs[i]! - cx) / span) * (1 - 2 * pad),
    y: points.length === 1 ? 0.5 : 0.5 + ((ys[i]! - cy) / span) * (1 - 2 * pad),
  }));
}
