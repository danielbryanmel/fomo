/**
 * Link de uma notificação → caminho interno do app. Só aceita caminho do próprio app ("/venue/…"), nunca URL de fora,
 * "//host" (que o navegador lê como outro site) nem esquemas. Usado no toque da notificação do app instalado.
 * Puro, sem imports: testado em scripts/push-nativo.test.mjs.
 */
export function safePushPath(url: unknown): string | null {
  if (typeof url !== 'string' || url.length > 300) return null;
  if (!url.startsWith('/') || url.startsWith('//') || url.includes('\\')) return null;
  if (/[\u0000-\u001f]/.test(url)) return null;
  return url;
}
