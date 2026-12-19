import type { Ref } from 'react';
import type { Region } from '@/lib/geo';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import type { GeoPoint, MapEvent, Venue } from '@/types/domain';

export type ExploreMapHandle = {
  animateTo: (region: Region) => void;
};

export type ExploreMapProps = {
  ref?: Ref<ExploreMapHandle>;
  initialRegion: Region;
  events: MapEvent[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Disparado ao terminar um movimento (debounce fica a cargo de quem consome). */
  onRegionChangeComplete: (region: Region) => void;
  /** Lugares reais (sem lotação): pinos discretos que levam à página do lugar. */
  venues?: Venue[];
  /** Rolês ao vivo com algum fundador presente: ganham um anel no pino (só web por enquanto). */
  founderIds?: ReadonlySet<string>;
  onVenuePress?: (id: string) => void;
  /** Mapa vivo (1.0): lugares como protagonistas, com estado ao vivo já calculado no relógio de agora. */
  liveVenues?: LiveVenueItem[];
  selectedVenueId?: string | null;
  onVenueSelect?: (id: string | null) => void;
  userLocation: GeoPoint | null;
  /** Raio de incerteza da localização (m). Mostrado como círculo no mapa. */
  userAccuracyM?: number | null;
  /** Espaço ocupado embaixo (bottom sheet) para centralizar pins acima dele. */
  bottomInset: number;
  topInset: number;
};
