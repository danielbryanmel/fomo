/** Convite aberto sem conta: lembra o rolê para voltar a ele depois do cadastro. */
import { Platform } from 'react-native';

const KEY = 'fomo.pendingInvite';
const store = () => (Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage : null);

export function savePendingInvite(eventId: string, inviter: string | null) {
  try {
    store()?.setItem(KEY, JSON.stringify({ eventId, inviter, at: Date.now() }));
    saveReferrer(inviter);
  } catch {
    /* sem armazenamento: a pessoa volta pelo link */
  }
}
/** Lê e apaga (vale por 1 dia). */
export function takePendingInvite(): { eventId: string; inviter: string | null } | null {
  try {
    const raw = store()?.getItem(KEY);
    if (!raw) return null;
    store()?.removeItem(KEY);
    const v = JSON.parse(raw) as { eventId: string; inviter: string | null; at: number };
    return Date.now() - v.at < 86400_000 ? v : null;
  } catch {
    return null;
  }
}

// ── Quem te chamou (vale XP para essa pessoa quando você começar a usar) ──
const REF = 'fomo.referrer';
const validUser = (u: string | null | undefined) => (u && /^[a-z0-9._]{2,30}$/i.test(u) ? u.toLowerCase() : null);

/** Guarda quem chamou (de um link ?ref= ou ?de=). Não sobrescreve um já guardado. */
export function saveReferrer(username: string | null | undefined) {
  const u = validUser(username);
  if (!u) return;
  try {
    if (!store()?.getItem(REF)) store()?.setItem(REF, JSON.stringify({ u, at: Date.now() }));
  } catch {
    /* sem armazenamento */
  }
}
/** Lê e apaga (vale 7 dias). */
export function takeReferrer(): string | null {
  try {
    const raw = store()?.getItem(REF);
    if (!raw) return null;
    store()?.removeItem(REF);
    const v = JSON.parse(raw) as { u: string; at: number };
    return Date.now() - v.at < 7 * 86400_000 ? validUser(v.u) : null;
  } catch {
    return null;
  }
}
/** Na primeira carga da web: captura ?ref= de qualquer link. */
export function captureReferrerFromUrl() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const q = new URLSearchParams(window.location.search);
    saveReferrer(q.get('ref') ?? q.get('de'));
  } catch {
    /* ignora */
  }
}
