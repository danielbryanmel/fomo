/**
 * Regra única de aparência dos lugares no mapa (FOMO 2.0, D0b). Sem React: o mapa web (CSS),
 * a lista e a vitrine leem daqui, e os testes (scripts/pinSpec.test.mjs) também.
 *
 * Três níveis, sempre nesta ordem de destaque:
 *  - live:  tem relato válido agora (fresco ou envelhecendo). Nunca entra em grupo.
 *  - known: lugar curado ou confirmado pela galera, sem relato agora.
 *  - base:  importado de base aberta e nunca confirmado. Discreto: ponto sem nome até o zoom 16.
 */
import type { CrowdLevel } from '@/types/domain';
import type { Freshness } from '@/features/live/freshness';

/** De onde o lugar veio. Os 69 atuais são `curated`; `imported` só existe a partir da B2. */
export type VenueOrigin = 'curated' | 'community' | 'imported';

export type PinTier = 'live' | 'known' | 'base';

export type PinInput = {
  origin: VenueOrigin;
  /** Importado que já recebeu relato, check-in ou confirmação de moderador. */
  confirmed?: boolean;
  freshness: Freshness;
  crowd: CrowdLevel | null;
};

export type PinSpec = {
  tier: PinTier;
  /** Diâmetro do círculo em px (tela). */
  size: number;
  /** Mostra o glifo da categoria dentro do círculo. */
  glyph: boolean;
  /** Zoom mínimo para mostrar o nome. 0 = sempre. */
  labelMinZoom: number;
  /** Pode ser absorvido por um grupo em zoom baixo. Ao vivo: nunca. */
  clusterable: boolean;
  /** 1 = cheio; envelhecendo fica em 0,6 com aro. */
  opacity: number;
  ring: boolean;
  /** Pulso contínuo: só Lotado fresco, e nunca com "reduzir movimento". */
  pulse: boolean;
  /** Ordem de desenho: maior fica por cima. */
  z: number;
  /** Lotação para a cor (só no nível live). */
  heat: CrowdLevel | null;
};

export function pinTier(p: PinInput): PinTier {
  if (p.freshness !== 'none' && p.crowd !== null) return 'live';
  if (p.origin === 'imported' && !p.confirmed) return 'base';
  return 'known';
}

export function pinSpec(p: PinInput, opts: { reduceMotion?: boolean } = {}): PinSpec {
  const tier = pinTier(p);
  if (tier === 'live') {
    const aging = p.freshness === 'aging';
    return {
      tier, size: 30, glyph: true, labelMinZoom: 0, clusterable: false,
      opacity: aging ? 0.6 : 1, ring: aging,
      pulse: !opts.reduceMotion && !aging && p.crowd === 4,
      z: 300 + (p.crowd ?? 0) * 10 + (aging ? 0 : 5), heat: p.crowd,
    };
  }
  if (tier === 'known') {
    return { tier, size: 22, glyph: true, labelMinZoom: 14, clusterable: true, opacity: 1, ring: true, pulse: false, z: 200, heat: null };
  }
  return { tier, size: 7, glyph: false, labelMinZoom: 16, clusterable: true, opacity: 1, ring: false, pulse: false, z: 100, heat: null };
}

/** Rótulo para leitor de tela, sem depender de cor. */
export function pinA11yLabel(name: string, s: PinSpec, crowdLabel?: string, age?: string): string {
  if (s.tier === 'live') return [name, crowdLabel, age].filter(Boolean).join(', ');
  if (s.tier === 'known') return `${name}, sem relato agora`;
  return `${name}, lugar da base, ainda não confirmado`;
}
