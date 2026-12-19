import { CROWD_LABEL } from '@/config/live';
import { ageLabel, type VenueLiveView } from './freshness';

/** Rótulo curto do estado (pin e lista). Nunca inventa estado: sem relato válido = "Sem relato agora". */
export function liveTitle(view: VenueLiveView): string {
  if (view.freshness === 'none') return 'Sem relato agora';
  if (view.crowd) return CROWD_LABEL[view.crowd];
  return view.reports === 1 ? '1 relato' : `${view.reports} relatos`;
}

/** Linha de apoio: idade, quantidade e aviso de envelhecimento. */
export function liveDetail(view: VenueLiveView): string {
  if (view.freshness === 'none') return 'Seja o primeiro a contar como está';
  const parts = [ageLabel(view.ageMin)];
  if (view.crowd) parts.push(view.reports === 1 ? '1 relato' : `${view.reports} relatos`);
  if (view.freshness === 'aging') parts.push('pode ter mudado');
  return parts.filter(Boolean).join(' · ');
}

/** Rótulo de acessibilidade completo. */
export function liveA11y(name: string, view: VenueLiveView): string {
  return `${name}. ${liveTitle(view)}${view.freshness === 'none' ? '' : `, ${liveDetail(view)}`}`;
}
