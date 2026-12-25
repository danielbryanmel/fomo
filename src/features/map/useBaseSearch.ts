import { useMemo } from 'react';
import type { Region } from '@/lib/geo';
import type { GeoPoint } from '@/types/domain';
import { searchBase, type BaseHit, type BaseRow } from './baseData';

/**
 * Busca na base aberta para a lista do mapa: só com texto digitado e fora do modo "só com relato". Distância a partir
 * de onde você está (ou do bairro escolhido); sem isso, do centro do mapa. Não repete lugar já listado pelo FOMO.
 */
export function useBaseSearch(places: readonly BaseRow[], query: string, origin: GeoPoint | null, region: Region,
  liveOnly: boolean, shownNames: readonly string[]): BaseHit[] {
  const ref = origin ?? region;
  return useMemo(
    () => (query.trim() && !liveOnly ? searchBase(places, query, { lat: ref.latitude, lon: ref.longitude }, 20, shownNames) : []),
    [places, query, liveOnly, ref.latitude, ref.longitude, shownNames],
  );
}
