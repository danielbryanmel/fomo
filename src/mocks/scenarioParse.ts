/** Parte pura do cenário de laboratório (sem imports, testável no Node). Ver scenario.ts. */
export type LabScenario = 'conta-nova';
export const SCENARIO_KEY = 'fomo.lab.cenario';
const KNOWN: readonly LabScenario[] = ['conta-nova'];

/** Puro (testável): parâmetro da URL vence o que estava guardado; 'padrao' limpa. */
export function resolveScenario(search: string, stored: string | null): { scenario: LabScenario | null; store: string | null | undefined } {
  const asked = new URLSearchParams(search).get('cenario');
  if (asked === 'padrao') return { scenario: null, store: null };
  if (asked && (KNOWN as readonly string[]).includes(asked)) return { scenario: asked as LabScenario, store: asked };
  const kept = stored && (KNOWN as readonly string[]).includes(stored) ? (stored as LabScenario) : null;
  return { scenario: kept, store: undefined };
}
