import { useEffect, useState } from 'react';
import { repositories } from '@/repositories';
import type { Venue } from '@/types/domain';

/**
 * R4 · Lugares salvos: um estado só para o app (cartão do mapa, ficha, "Quero ir").
 * `available = false` quando o banco ainda não tem a tabela (migração pendente): os botões somem.
 */
export type SavedLite = Pick<Venue, 'id' | 'name' | 'kind' | 'neighborhood'>;
type State = { loaded: boolean; available: boolean; list: SavedLite[] };
let state: State = { loaded: false, available: false, list: [] };
let loading: Promise<void> | null = null;
const subs = new Set<(s: State) => void>();
const emit = () => subs.forEach((f) => f(state));

export function loadSavedVenues(force = false): Promise<void> {
  if (loading && !force) return loading;
  loading = repositories.venues.savedVenues()
    .then((l) => { state = { loaded: true, available: l !== null, list: l ?? [] }; })
    .catch(() => { state = { loaded: true, available: false, list: [] }; })
    .finally(() => { emit(); });
  return loading;
}

export function useSavedVenues(): State & { reload: () => Promise<void> } {
  const [s, set] = useState(state);
  useEffect(() => {
    subs.add(set);
    if (!state.loaded) void loadSavedVenues();
    return () => { subs.delete(set); };
  }, []);
  return { ...s, reload: () => loadSavedVenues(true) };
}

/** Alterna e atualiza todo mundo na hora (sem esperar o servidor para redesenhar; desfaz se falhar). */
export async function toggleSaved(v: SavedLite): Promise<boolean> {
  const was = state.list.some((x) => x.id === v.id);
  state = { ...state, list: was ? state.list.filter((x) => x.id !== v.id) : [v, ...state.list] };
  emit();
  try {
    const now = await repositories.venues.toggleSavedVenue(v.id);
    if (now === was) { state = { ...state, list: now ? [v, ...state.list] : state.list.filter((x) => x.id !== v.id) }; emit(); }
    if (now) repositories.analytics.log('venue_saved', { venue_id: v.id });
    return now;
  } catch (e) {
    state = { ...state, list: was ? [v, ...state.list] : state.list.filter((x) => x.id !== v.id) };
    emit();
    throw e;
  }
}
