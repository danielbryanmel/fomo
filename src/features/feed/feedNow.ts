/**
 * R5 · Feed "Agora": lógica pura (testada em scripts/feed-agora.test.mjs).
 * Tudo aqui vem de dados reais do servidor (venues_live_in_bounds e venue_friends_now). Sem relato válido, nada entra.
 */
export type Freshness = 'fresh' | 'aging' | 'none';
export type NowItem = { id: string; name: string; crowd: number | null; freshness: Freshness; ageMin: number | null };

/** Ordem: fresco antes de envelhecendo; depois lotação (maior primeiro); depois o relato mais novo. */
export function rankNow<T extends NowItem>(items: T[]): T[] {
  const f = (x: NowItem) => (x.freshness === 'fresh' ? 0 : 1);
  return items
    .filter((x) => x.freshness !== 'none')
    .sort((a, b) => f(a) - f(b) || (b.crowd ?? 0) - (a.crowd ?? 0) || (a.ageMin ?? 1e9) - (b.ageMin ?? 1e9));
}

/**
 * Destaque = o primeiro do ranking, só se for fresco e com lotação liberada pelo servidor (Cheio ou Lotado).
 * "Tranquilo" ou relato envelhecendo não viram destaque: seria vender movimento que não está lá.
 */
export function splitNow<T extends NowItem>(items: T[], max = 4): { highlight: T | null; others: T[]; total: number } {
  const r = rankNow(items);
  const top = r[0];
  const highlight = top && top.freshness === 'fresh' && (top.crowd ?? 0) >= 3 ? top : null;
  return { highlight, others: r.filter((x) => x !== highlight).slice(0, max), total: r.length };
}

export type FriendAt = { venueId: string; venueName: string; names: string[]; count: number; sinceMin: number };

/**
 * Junta "quem está onde" (só amigos com check-in visível para mim; o servidor já filtrou). Uma pessoa está num lugar só:
 * se o mesmo amigo aparecer em dois lugares, vale o check-in mais recente. Mais gente primeiro.
 */
export function friendsOut(per: { venueId: string; venueName: string; friends: { username: string; displayName: string | null; sinceMin: number }[] }[]): FriendAt[] {
  const where = new Map<string, { venueId: string; sinceMin: number }>();
  for (const p of per) for (const f of p.friends) {
    const cur = where.get(f.username);
    if (!cur || f.sinceMin < cur.sinceMin) where.set(f.username, { venueId: p.venueId, sinceMin: f.sinceMin });
  }
  return per
    .map((p) => ({ ...p, friends: p.friends.filter((f) => where.get(f.username)?.venueId === p.venueId) }))
    .filter((p) => p.friends.length > 0)
    .map((p) => ({
      venueId: p.venueId,
      venueName: p.venueName,
      names: p.friends.map((f) => (f.displayName ?? f.username).split(' ')[0]!),
      count: p.friends.length,
      sinceMin: Math.min(...p.friends.map((f) => f.sinceMin)),
    }))
    .sort((a, b) => b.count - a.count || a.sinceMin - b.sinceMin);
}

/** "Lia", "Lia e Caio", "Lia, Caio e mais 2". */
export function namesLine(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} e ${names[1]}`;
  return `${names[0]}, ${names[1]} e mais ${names.length - 2}`;
}
