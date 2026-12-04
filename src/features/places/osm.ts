/**
 * Lugares do mapa aberto (OpenStreetMap, via Photon/komoot — gratuito, sem chave).
 * Usado no "Tô aqui": a pessoa acha o bar/balada onde está mesmo que o FOMO ainda não tenha mapeado.
 * Só sai daqui a posição aproximada da busca, nunca dado da pessoa.
 */
import { distanceM } from '@/lib/geo';
import type { GeoPoint } from '@/types/domain';

export type OsmPlace = {
  ref: string; // ex.: "node/123"
  name: string;
  latitude: number;
  longitude: number;
  address: string | null;
  neighborhood: string | null;
  kind: 'bar' | 'balada' | 'samba' | 'pub' | 'casa_de_show' | 'ponto';
  label: string; // "Bar", "Balada", "Restaurante"…
  distanceM: number;
};

const LABEL: Record<string, string> = {
  bar: 'Bar', pub: 'Pub', nightclub: 'Balada', biergarten: 'Cervejaria', music_venue: 'Casa de show', theatre: 'Teatro',
  arts_centre: 'Centro cultural', events_venue: 'Espaço de eventos', restaurant: 'Restaurante', cafe: 'Café', fast_food: 'Lanchonete',
  karaoke_box: 'Karaokê', concert_hall: 'Casa de show', dance: 'Dança', community_centre: 'Espaço', social_club: 'Clube',
};

function kindOf(v: string): OsmPlace['kind'] {
  if (v === 'nightclub' || v === 'dance') return 'balada';
  if (v === 'pub' || v === 'biergarten') return 'pub';
  if (v === 'music_venue' || v === 'concert_hall' || v === 'theatre' || v === 'events_venue') return 'casa_de_show';
  if (v === 'bar') return 'bar';
  return 'ponto';
}

type Feature = { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> };

function toPlace(f: Feature, me: GeoPoint): OsmPlace | null {
  const p = f.properties;
  if (!p.name) return null;
  const [lng, lat] = f.geometry.coordinates;
  const street = [p.street, p.housenumber].filter(Boolean).join(', ');
  const area = p.district || p.locality || p.suburb || null;
  const value = p.osm_value ?? '';
  return {
    ref: `${(p.osm_type ?? 'N') === 'N' ? 'node' : p.osm_type === 'W' ? 'way' : 'relation'}/${p.osm_id}`,
    name: p.name,
    latitude: lat,
    longitude: lng,
    address: [street, area, p.city].filter(Boolean).join(' — ') || null,
    neighborhood: area,
    kind: kindOf(value),
    label: LABEL[value] ?? 'Lugar',
    distanceM: Math.round(distanceM(me, { latitude: lat, longitude: lng })),
  };
}

async function photon(path: string, me: GeoPoint): Promise<OsmPlace[]> {
  const res = await fetch(`https://photon.komoot.io/${path}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) return [];
  const j = (await res.json()) as { features?: Feature[] };
  return (j.features ?? []).map((f) => toPlace(f, me)).filter((x): x is OsmPlace => !!x);
}

/** Lugares de rolê perto de onde a pessoa está (bares, baladas, casas de show…). */
export async function nearbyNightPlaces(me: GeoPoint): Promise<OsmPlace[]> {
  const tags = ['amenity:bar', 'amenity:pub', 'amenity:nightclub', 'amenity:biergarten', 'amenity:music_venue', 'amenity:events_venue', 'amenity:theatre', 'amenity:restaurant'];
  const q = tags.map((t) => `osm_tag=${encodeURIComponent(t)}`).join('&');
  const all = await photon(`reverse?lat=${me.latitude}&lon=${me.longitude}&radius=0.5&limit=40&lang=default&${q}`, me).catch(() => []);
  return dedupe(all).filter((p) => p.distanceM <= 500).sort((a, b) => a.distanceM - b.distanceM).slice(0, 15);
}

/** Busca por nome, puxando para perto da pessoa. */
export async function searchPlaces(query: string, me: GeoPoint): Promise<OsmPlace[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const list = await photon(`api/?q=${encodeURIComponent(q)}&lat=${me.latitude}&lon=${me.longitude}&limit=12&lang=default&location_bias_scale=0.6`, me).catch(() => []);
  return dedupe(list).filter((p) => p.distanceM <= 3000).sort((a, b) => a.distanceM - b.distanceM);
}

function dedupe(list: OsmPlace[]) {
  const seen = new Set<string>();
  return list.filter((p) => (seen.has(p.ref) ? false : (seen.add(p.ref), true)));
}
