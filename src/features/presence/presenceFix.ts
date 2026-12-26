/**
 * R2a · Reaproveitar a leitura de localização do "Tô aqui" no relato, sem pedir de novo.
 *
 * Regras (sem dependências: os testes leem daqui):
 *  - Só em memória, nunca em disco: some ao fechar o app. Coordenada não é guardada além disso.
 *  - Vale por FIX_MAX_AGE_MS e só com precisão até FIX_MAX_ACCURACY_M. Fora disso, o relato faz UMA leitura nova.
 *  - Não substitui a validação: o servidor continua comparando o ponto enviado com o lugar (200 m, rolê ao vivo,
 *    intervalo entre relatos). Aqui só se evita perguntar duas vezes a mesma coisa em menos de 3 minutos.
 *  - Depois de usada num relato aceito, é descartada.
 */
export type GeoFix = { point: { latitude: number; longitude: number }; accuracyM: number | null; at: number };

export const FIX_MAX_AGE_MS = 3 * 60_000;
export const FIX_MAX_ACCURACY_M = 150;

let current: GeoFix | null = null;

/** A leitura ainda serve para o relato? */
export function isFixFresh(f: GeoFix | null, now = Date.now()): f is GeoFix {
  if (!f) return false;
  const age = now - f.at;
  if (age < 0 || age > FIX_MAX_AGE_MS) return false;
  return f.accuracyM !== null && f.accuracyM <= FIX_MAX_ACCURACY_M;
}

export function rememberPresenceFix(point: GeoFix['point'], accuracyM: number | null, now = Date.now()) {
  current = { point, accuracyM, at: now };
}

/** Leitura recente e precisa, ou null (aí o relato lê de novo, uma vez). */
export function freshPresenceFix(now = Date.now()): GeoFix | null {
  return isFixFresh(current, now) ? current : null;
}

export function clearPresenceFix() {
  current = null;
}

/**
 * Depois do check-in: relato só se o rolê está acontecendo agora (o servidor recusa relato fora disso);
 * check-in antecipado (até 3 h antes) termina na confirmação.
 */
export function afterCheckin(happeningNow: boolean, wasNew: boolean): 'report' | 'done' {
  return happeningNow && wasNew ? 'report' : 'done';
}

/** Orçamento de toques do fluxo completo (do lugar escolhido ao relato enviado). */
export const PRESENCE_TAP_BUDGET = 6;
