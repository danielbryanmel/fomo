/** Avisa quem mostra destaques (perfil) que algo mudou. */
const listeners = new Set<() => void>();
export const highlightsChanged = {
  emit: () => listeners.forEach((fn) => fn()),
  on(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
};
