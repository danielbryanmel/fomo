/**
 * R2a · Aviso "algo ao vivo mudou" dentro do app (sem servidor): depois de um relato aceito, o mapa e a lista
 * recarregam a área na hora, sem esperar a próxima atualização de 60 s nem pedir para puxar a tela.
 */
const listeners = new Set<() => void>();

export function notifyLiveChanged() {
  for (const fn of listeners) fn();
}

export function onLiveChanged(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
