import type { BaseHit } from '@/features/map/baseData';
import type { MapEvent } from '@/types/domain';
import type { LiveVenueItem } from './useLiveVenues';

/** Linhas da folha "Agora": lugares (ao vivo primeiro), sem relato, resultados da base (só na busca) e, se ligados, os rolês. */
export type SheetRow =
  | { type: 'venue'; key: string; item: LiveVenueItem }
  | { type: 'divider'; key: string; label: string; hint?: string }
  | { type: 'event'; key: string; event: MapEvent }
  | { type: 'base'; key: string; hit: BaseHit };

export function buildSheetRows(a: {
  items: readonly LiveVenueItem[]; withLive: readonly LiveVenueItem[]; liveOnly: boolean; baseHits: readonly BaseHit[];
  events: readonly MapEvent[] | null; selected: MapEvent | null;
}): SheetRow[] {
  const out: SheetRow[] = [];
  const without = a.liveOnly ? [] : a.items.filter((i) => i.view.freshness === 'none');
  for (const item of a.withLive) out.push({ type: 'venue', key: item.v.id, item });
  if (without.length) {
    out.push({ type: 'divider', key: 'd-none', label: 'Sem relato agora', hint: 'Chegou num desses? Toque e conte como está.' });
    for (const item of without) out.push({ type: 'venue', key: item.v.id, item });
  }
  // base aberta: depois dos lugares do FOMO, separada e com a ressalva de que ninguém confirmou
  if (a.baseHits.length) {
    out.push({ type: 'divider', key: 'd-base', label: 'Na base · ainda não confirmados', hint: 'Fonte: Overture Maps. Ninguém do FOMO contou como estão.' });
    for (const hit of a.baseHits) out.push({ type: 'base', key: `b:${hit.id}`, hit });
  }
  if (a.events?.length) {
    out.push({ type: 'divider', key: 'd-ev', label: 'Rolês marcados' });
    const evs = a.selected ? [a.selected, ...a.events.filter((e) => e.id !== a.selected!.id)] : a.events;
    for (const event of evs) out.push({ type: 'event', key: `e:${event.id}`, event });
  }
  return out;
}
