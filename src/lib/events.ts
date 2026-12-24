import type { FomoEvent } from '@/types/domain';

/** Mesmo critério do backend (exibição). */
export function isHappeningNow(e: Pick<FomoEvent, 'status' | 'startsAt' | 'endsAt'>, at = Date.now()) {
  const start = Date.parse(e.startsAt);
  const end = e.endsAt ? Date.parse(e.endsAt) : start + 6 * 3_600_000;
  return e.status === 'approved' && start <= at && end > at;
}

/**
 * R2a · O relógio do aparelho pode estar errado. Quem decide se o rolê está acontecendo é o servidor; o app só
 * barra antes de mostrar o formulário quando está CLARAMENTE fora (com folga de `tolMs`), para não impedir
 * um relato que o servidor aceitaria.
 */
export function clearlyNotLive(e: Pick<FomoEvent, 'status' | 'startsAt' | 'endsAt'>, at = Date.now(), tolMs = 30 * 60_000) {
  if (e.status !== 'approved') return true;
  const start = Date.parse(e.startsAt);
  const end = e.endsAt ? Date.parse(e.endsAt) : start + 6 * 3_600_000;
  return at < start - tolMs || at > end + tolMs;
}

/** "ATÉ 05H" / "21H–02H" */
export function formatHours(e: Pick<FomoEvent, 'startsAt' | 'endsAt'>, now = Date.now()) {
  const h = (iso: string) => `${String(new Date(iso).getHours()).padStart(2, '0')}h`;
  if (Date.parse(e.startsAt) <= now && e.endsAt) return `até ${h(e.endsAt)}`;
  return e.endsAt ? `${h(e.startsAt)}–${h(e.endsAt)}` : `a partir das ${h(e.startsAt)}`;
}

/** Janela do check-in (igual ao banco): de 3 h antes do início até 2 h depois do fim. */
export function checkinOpen(e: Pick<FomoEvent, 'status' | 'startsAt' | 'endsAt'>, at = Date.now()) {
  if (e.status === 'cancelled' || e.status === 'pending') return false;
  const start = new Date(e.startsAt).getTime();
  const end = e.endsAt ? new Date(e.endsAt).getTime() : start + 10 * 3600_000;
  return at >= start - 3 * 3600_000 && at <= end + 2 * 3600_000;
}
