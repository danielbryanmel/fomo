import { CROWD_LABEL } from '@/config/live';
import type { LiveConfidence } from '@/types/domain';
import { ageLabel, type VenueLiveView } from './freshness';

/** Explicação em uma linha do grau de confiança (calculado no servidor). */
export const CONFIDENCE_TEXT: Record<LiveConfidence, string> = {
  alta: 'Confiança alta: 3 ou mais pessoas nos últimos 30 min',
  media: 'Confiança média: 2 ou mais pessoas na última hora',
  baixa: 'Confiança baixa: só 1 pessoa contou ou o relato já tem mais de 1 h',
};

/** Rótulo curto do estado (pin e lista). Nunca inventa estado: sem relato válido = "Sem relato agora". */
export function liveTitle(view: VenueLiveView): string {
  if (view.freshness === 'none') return 'Sem relato agora';
  if (view.crowd) return CROWD_LABEL[view.crowd];
  return view.reports === 1 ? '1 pessoa contou' : `${view.reports} pessoas contaram`;
}

/** Linha de apoio: idade, quantidade e aviso de envelhecimento. */
export function liveDetail(view: VenueLiveView): string {
  if (view.freshness === 'none') return 'Seja o primeiro a contar como está';
  const parts = [ageLabel(view.ageMin)];
  if (view.crowd) parts.push(view.reports === 1 ? '1 pessoa' : `${view.reports} pessoas`);
  if (view.freshness === 'aging') parts.push('pode ter mudado');
  return parts.filter(Boolean).join(' · ');
}

/** Rótulo de acessibilidade completo. */
export function liveA11y(name: string, view: VenueLiveView): string {
  return `${name}. ${liveTitle(view)}${view.freshness === 'none' ? '' : `, ${liveDetail(view)}`}`;
}
