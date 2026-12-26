// Sem imports com alias: testado direto no Node (scripts/rc-fechamento.test.mjs).

/** Erro de chave única do Postgres (23505): o registro que se queria criar já existe. */
export function isDuplicate(error: unknown): boolean {
  if (!error) return false;
  const e = error as { code?: string; message?: string };
  return e.code === '23505' || /duplicate key|23505/i.test(e.message ?? '');
}

/**
 * Inserção de alternância (salvar, seguir): se o registro já existe — dois toques rápidos fazem duas inserções
 * correrem juntas —, o resultado é o mesmo que a pessoa queria ("salvo"). Antes isso virava erro na tela
 * (produção, /feed, 30/11). Qualquer outro erro continua subindo.
 */
export function okIfDuplicate<T>(res: { data: T; error: unknown }, onError: (e: unknown) => Error): { data: T | null; duplicate: boolean } {
  if (!res.error) return { data: res.data, duplicate: false };
  if (isDuplicate(res.error)) return { data: null, duplicate: true };
  throw onError(res.error);
}
