/**
 * Aceite dos Termos por ação.
 *
 * O app NÃO bloqueia a navegação: mapa, busca, lugares e perfis ficam livres. Só as ações que publicam algo
 * para outras pessoas ou registram presença passam por `gated()` (ver src/repositories/index.ts), que:
 *  1. pede o aceite antes, se já sabemos que falta;
 *  2. se o servidor recusar por termos (ou por permissão, sem sabermos o estado), confere com o servidor,
 *     pede o aceite e tenta UMA vez de novo.
 * A garantia de verdade está no banco (migração terms_gate): isto aqui é só a experiência.
 */

/** Versão dos Termos que este app mostra. O servidor manda a exigida em my_preferences().termsRequiredVersion. */
export const TERMS_VERSION = '2026-12';

/** current = em dia · missing = falta aceitar (ou versão antiga) · unknown = não deu para saber (não bloqueia) */
export type ConsentState = 'current' | 'missing' | 'unknown';

export class TermsRequiredError extends Error {
  readonly code = 'terms_required';
  constructor() {
    super('Para continuar, aceite os Termos de uso.');
  }
}

export class ConsentDeclinedError extends Error {
  readonly code = 'consent_declined';
  constructor() {
    super('Para publicar ou fazer check-in, é preciso aceitar os Termos.');
  }
}

type Prompt = () => Promise<boolean>;
type Refresh = () => Promise<ConsentState>;

let state: ConsentState = 'unknown';
let prompt: Prompt | null = null;
let refresh: Refresh | null = null;
let inflight: Promise<boolean> | null = null;
const listeners = new Set<(s: ConsentState) => void>();

export function getConsentState() {
  return state;
}

export function setConsentState(s: ConsentState) {
  if (s === state) return;
  state = s;
  listeners.forEach((l) => l(s));
}

export function subscribeConsent(l: (s: ConsentState) => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** A folha (ConsentHost) se registra aqui; devolve true se a pessoa aceitou. */
export function registerConsentPrompt(p: Prompt | null) {
  prompt = p;
}

/** O AuthProvider registra como reler o estado no servidor. */
export function registerConsentRefresh(r: Refresh | null) {
  refresh = r;
}

/** Abre a folha (uma só, mesmo com várias ações ao mesmo tempo). */
export async function askConsent(): Promise<boolean> {
  if (!prompt) return false;
  inflight ??= prompt().finally(() => {
    inflight = null;
  });
  return inflight;
}

function looksLikeTermsError(e: unknown) {
  if (e instanceof TermsRequiredError) return true;
  const msg = String((e as { message?: string })?.message ?? '');
  return /terms_required/.test(msg);
}

function looksLikePermissionError(e: unknown) {
  const msg = String((e as { message?: string })?.message ?? '');
  return /permiss|row-level security|42501/i.test(msg);
}

/** Executa uma ação que exige o aceite. Nunca prende quem já está em dia. */
export async function gated<T>(run: () => Promise<T>): Promise<T> {
  if (state === 'missing') {
    if (!(await askConsent())) throw new ConsentDeclinedError();
  }
  try {
    return await run();
  } catch (e) {
    let needs = looksLikeTermsError(e);
    // inserção direta recusada pela política só diz "sem permissão": confere com o servidor antes de concluir
    if (!needs && looksLikePermissionError(e) && state !== 'current' && refresh) {
      needs = (await refresh().catch(() => 'unknown' as const)) === 'missing';
    }
    if (!needs) throw e;
    setConsentState('missing');
    if (!(await askConsent())) throw new ConsentDeclinedError();
    return run();
  }
}

/** Embrulha os métodos indicados de um objeto (mesma assinatura). */
export function gateMethods<O extends object>(obj: O, names: readonly (keyof O)[]): O {
  const out = { ...obj } as Record<string, unknown>;
  for (const n of names) {
    const fn = (obj as Record<string, unknown>)[n as string];
    if (typeof fn !== 'function') throw new Error(`gateMethods: ${String(n)} não é função`);
    out[n as string] = (...args: unknown[]) => gated(() => (fn as (...a: unknown[]) => Promise<unknown>).apply(obj, args));
  }
  return out as O;
}

/** Lê o estado a partir de my_preferences(), funcionando antes e depois das migrações. */
export function consentFromPreferences(p: { termsCurrent?: boolean; termsRequiredVersion?: string; termsVersion?: string | null } | null): ConsentState {
  if (!p) return 'unknown';
  if (typeof p.termsCurrent === 'boolean') return p.termsCurrent ? 'current' : 'missing'; // servidor com o bloqueio
  if ('termsVersion' in p) return p.termsVersion === TERMS_VERSION ? 'current' : 'missing'; // servidor só com accept_terms
  return 'unknown'; // servidor antigo: não há como aceitar ainda, então não pede
}
