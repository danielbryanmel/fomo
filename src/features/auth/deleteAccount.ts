// Sem imports com alias: testado direto no Node (scripts/rc-fechamento.test.mjs).

/** Palavra que a pessoa digita para confirmar a exclusão da conta. */
export const DELETE_WORD = 'EXCLUIR';

/** Confirma só com a palavra exata (sem diferença de maiúsculas, espaços nas pontas ignorados). */
export function canDelete(typed: string): boolean {
  return typed.trim().toUpperCase() === DELETE_WORD;
}
