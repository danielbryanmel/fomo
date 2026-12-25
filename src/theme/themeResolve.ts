/** Regras do tema, puras (sem imports): testadas em scripts/tema-nativo.test.mjs. */
export type ThemePref = 'system' | 'dark' | 'light';
export type ThemeMode = 'dark' | 'light';
export const THEME_KEY = 'fomo.theme.v1';

/** Valor salvo → preferência. Lixo ou nada = o padrão da plataforma. */
export function parsePref(raw: string | null | undefined, fallback: ThemePref): ThemePref {
  return raw === 'dark' || raw === 'light' || raw === 'system' ? raw : fallback;
}

/** "sistema" segue o aparelho; sem resposta do aparelho, noite (a identidade do FOMO). */
export function resolveMode(pref: ThemePref, system: string | null | undefined): ThemeMode {
  if (pref !== 'system') return pref;
  return system === 'light' ? 'light' : 'dark';
}

/** No app instalado as cores são fixadas na abertura: trocar exige recarregar quando o resultado muda. */
export function needsReload(baked: ThemeMode, pref: ThemePref, system: string | null | undefined): boolean {
  return resolveMode(pref, system) !== baked;
}
