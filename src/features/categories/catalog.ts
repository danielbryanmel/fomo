/**
 * E2 · Catálogo de categorias do FOMO. Uma categoria tem DUAS origens possíveis e elas nunca se misturam:
 *  - `confirmed`: definida pela curadoria ou pela galera → ícone cheio, nome simples ("Bar").
 *  - `imported`: suposição da fonte aberta (Overture `basic_category`) → sem ícone no mapa (ponto de base),
 *    e no texto sempre com a ressalva "segundo a base", contorno tracejado.
 * `status`: `ativa` existe hoje como tipo de lugar no banco; `futura` já tem ícone e regra, mas ainda não é tipo.
 */
import type { GlyphKind } from './glyphs';

export type CategoryId = Exclude<GlyphKind, 'ponto'>;
export type CategoryOrigin = 'imported' | 'confirmed';

export type Category = {
  id: CategoryId;
  label: string;
  /** Plural para filtros e listas. */
  plural: string;
  glyph: GlyphKind;
  status: 'ativa' | 'futura';
  /** Rótulo usado quando a categoria veio só da fonte importada (nunca promete o que não foi confirmado). */
  importedLabel: string;
};

export const CATEGORIES: readonly Category[] = [
  { id: 'bar', label: 'Bar', plural: 'Bares', glyph: 'bar', status: 'ativa', importedLabel: 'Bar' },
  { id: 'boteco', label: 'Boteco', plural: 'Botecos', glyph: 'boteco', status: 'futura', importedLabel: 'Boteco' },
  { id: 'pub', label: 'Pub', plural: 'Pubs', glyph: 'pub', status: 'ativa', importedLabel: 'Pub' },
  { id: 'balada', label: 'Balada', plural: 'Baladas', glyph: 'balada', status: 'ativa', importedLabel: 'Balada' },
  { id: 'rooftop', label: 'Rooftop', plural: 'Rooftops', glyph: 'rooftop', status: 'futura', importedLabel: 'Rooftop' },
  { id: 'samba', label: 'Samba', plural: 'Samba e pagode', glyph: 'samba', status: 'ativa', importedLabel: 'Samba' },
  // "music_venue" da fonte mistura casa de show, bar com palco e estúdio: sem confirmação, NÃO é "Música ao vivo"
  { id: 'musica_ao_vivo', label: 'Música ao vivo', plural: 'Música ao vivo', glyph: 'musica_ao_vivo', status: 'futura', importedLabel: 'Casa com palco' },
  { id: 'casa_de_show', label: 'Shows', plural: 'Shows', glyph: 'casa_de_show', status: 'ativa', importedLabel: 'Casa de show' },
  { id: 'restaurante', label: 'Restaurante', plural: 'Restaurantes', glyph: 'restaurante', status: 'futura', importedLabel: 'Restaurante' },
];

export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, Category>;

/**
 * Categoria da fonte (Overture `basic_category`) → categoria do FOMO, sempre como `imported`.
 * Restaurante fica de fora do piloto (decisão de 23/12): o mapeamento existe só para a regra estar escrita.
 */
export const OVERTURE_TO_FOMO: Readonly<Record<string, CategoryId>> = {
  bar: 'bar', cocktail_bar: 'bar', wine_bar: 'bar', beer_bar: 'bar', sports_bar: 'bar', lounge: 'bar',
  alcoholic_beverage_venue: 'bar', brewery: 'pub', pub: 'pub',
  dance_club: 'balada', night_club: 'balada', nightlife_venue: 'balada', karaoke: 'balada',
  music_venue: 'musica_ao_vivo', jazz_and_blues: 'musica_ao_vivo',
  performing_arts_venue: 'casa_de_show', comedy_club: 'casa_de_show',
  restaurant: 'restaurante',
};

/** Texto da categoria conforme a origem. Importada: "Casa com palco · segundo a base". Confirmada: "Música ao vivo". */
export function categoryText(id: CategoryId | null | undefined, origin: CategoryOrigin): string {
  const c = id ? CATEGORY[id] : undefined;
  if (!c) return origin === 'imported' ? 'Lugar · segundo a base' : 'Lugar';
  return origin === 'imported' ? `${c.importedLabel} · segundo a base` : c.label;
}
