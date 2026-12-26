// Sem imports com alias: testado direto no Node (scripts/rc-fechamento.test.mjs).

/** Frase do cartão de convite: concordância certa (1 entrou / 2 entraram) e o que falta para o selo. */
export function inviteProgressText({ joined, active, goal }: { joined: number; active: number; goal: number }): string {
  if (active >= goal) return 'O selo já está no seu perfil.';
  const falta = goal - active;
  const base = `${falta === 1 ? 'Falta 1 amigo ativo' : `Faltam ${falta} amigos ativos`} (ativo = fez o 1º check-in ou post).`;
  const pend = joined - active;
  if (pend <= 0) return base;
  return `${base} ${pend === 1 ? '1 entrou e ainda não fez' : `${pend} entraram e ainda não fizeram`} o 1º check-in.`;
}
