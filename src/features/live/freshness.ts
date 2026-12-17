/**
 * Frescor da informação ao vivo — uma regra só para mapa, cartão, lista e ficha.
 * Os limites vêm do servidor (ttlMin, freshMin); aqui só se aplica ao relógio de agora,
 * porque o app pode ficar aberto por horas e um relato válido na consulta vence depois dela.
 */
import type { CrowdLevel, LiveVenue } from '@/types/domain';

export type Freshness = 'fresh' | 'aging' | 'none';
export type LiveLimits = { ttlMin: number; freshMin: number };

/** Minutos desde o relato, pelo relógio corrigido (offset = relógio do servidor − relógio do aparelho). */
export function ageMin(lastReportAt: string | null, nowMs: number, offsetMs = 0): number | null {
  if (!lastReportAt) return null;
  const t = Date.parse(lastReportAt);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((nowMs + offsetMs - t) / 60_000));
}

export function freshnessOf(lastReportAt: string | null, nowMs: number, limits: LiveLimits, offsetMs = 0): Freshness {
  const a = ageMin(lastReportAt, nowMs, offsetMs);
  if (a === null || a >= limits.ttlMin) return 'none';
  return a < limits.freshMin ? 'fresh' : 'aging';
}

/** "agora", "há 12 min", "há 1 h 05". */
export function ageLabel(min: number | null): string {
  if (min === null) return '';
  if (min < 2) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `há ${h} h ${String(m).padStart(2, '0')}` : `há ${h} h`;
}

export type VenueLiveView = {
  freshness: Freshness;
  /** Lotação só quando válida e com o mínimo de relatos; vencida vira null. */
  crowd: CrowdLevel | null;
  /** Relatos ainda válidos agora (0 se tudo venceu desde a consulta). */
  reports: number;
  ageMin: number | null;
};

export function venueLiveView(v: LiveVenue, nowMs: number, limits: LiveLimits, offsetMs = 0): VenueLiveView {
  const freshness = freshnessOf(v.live.lastReportAt, nowMs, limits, offsetMs);
  if (freshness === 'none') return { freshness, crowd: null, reports: 0, ageMin: null };
  return { freshness, crowd: v.live.crowd, reports: v.live.reportsCount, ageMin: ageMin(v.live.lastReportAt, nowMs, offsetMs) };
}

/** Ordem da lista: ao vivo (recente antes de envelhecendo) e depois distância; sem distância, por nome. */
export function compareLive(a: { view: VenueLiveView; v: LiveVenue }, b: { view: VenueLiveView; v: LiveVenue }): number {
  const rank = (x: Freshness) => (x === 'fresh' ? 0 : x === 'aging' ? 1 : 2);
  return rank(a.view.freshness) - rank(b.view.freshness)
    || (a.v.distanceM ?? Number.MAX_SAFE_INTEGER) - (b.v.distanceM ?? Number.MAX_SAFE_INTEGER)
    || a.v.name.localeCompare(b.v.name, 'pt-BR');
}
