/**
 * Só o modo de demonstração (dados locais, sem servidor) usa isto. Testes de navegador (scripts/lab/r2a-presenca.py)
 * contam as chamadas e simulam falhas de rede, sessão expirada etc. sem tocar em banco nenhum.
 *   window.__fomoMockFail = { checkIn: 'mensagem' }  → a próxima chamada falha com essa mensagem (uma vez)
 *   window.__fomoMockCalls                          → { checkIn: 2, reportAccepted: 1, ... }
 */
type Hooks = { __fomoMockFail?: Record<string, string>; __fomoMockCalls?: Record<string, number> };
const g = globalThis as unknown as Hooks;

export function mockCall(op: string) {
  g.__fomoMockCalls = g.__fomoMockCalls ?? {};
  g.__fomoMockCalls[op] = (g.__fomoMockCalls[op] ?? 0) + 1;
  const msg = g.__fomoMockFail?.[op];
  if (msg) {
    delete g.__fomoMockFail![op];
    throw new Error(msg);
  }
}
