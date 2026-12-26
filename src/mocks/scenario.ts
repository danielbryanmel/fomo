/**
 * Cenários do laboratório (só build de laboratório + dados de demonstração locais; nunca Supabase, nunca produção).
 *
 *   ?cenario=conta-nova  → a pessoa acabou de criar a conta: perfil vazio, sem amigos, sem seguidores, sem relatos,
 *                          sem salvos, sem conversas, sem grupos e sem notificações. A cidade (lugares, rolês e posts
 *                          públicos de outras pessoas) continua lá, como estaria para alguém novo de verdade.
 *   ?cenario=padrao      → volta à demonstração normal.
 *
 * Vale para a aba inteira (sessionStorage), então dá para navegar sem repetir o parâmetro. A escolha é lida UMA vez,
 * quando os dados de demonstração carregam; para trocar, abra o link com o parâmetro (a página recarrega).
 * Tudo aqui é dado de teste e a tela mostra o selo "Laboratório · conta nova".
 */
import { Platform } from 'react-native';
import { lab } from '@/config/env';

import { resolveScenario, SCENARIO_KEY, type LabScenario } from './scenarioParse';

export { SCENARIO_KEY, type LabScenario };

function read(): LabScenario | null {
  if (!lab || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const r = resolveScenario(window.location.search, window.sessionStorage.getItem(SCENARIO_KEY));
    if (r.store === null) window.sessionStorage.removeItem(SCENARIO_KEY);
    else if (r.store) window.sessionStorage.setItem(SCENARIO_KEY, r.store);
    return r.scenario;
  } catch {
    return null;
  }
}

export const labScenario: LabScenario | null = read();
export const freshAccount = labScenario === 'conta-nova';
