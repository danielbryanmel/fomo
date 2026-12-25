/**
 * Web: o tema é trocado por variáveis CSS (mode.ts) e a preferência fica no localStorage do navegador.
 * O app instalado usa nativeScheme.native.ts.
 */
import { parsePref, THEME_KEY, type ThemeMode, type ThemePref } from './themeResolve';

/** Na web, sem escolha salva, o padrão é a noite. */
export const DEFAULT_PREF: ThemePref = 'dark';

export function readStoredPref(): ThemePref {
  try {
    return parsePref(typeof localStorage === 'undefined' ? null : localStorage.getItem(THEME_KEY), DEFAULT_PREF);
  } catch {
    return DEFAULT_PREF;
  }
}
export function writeStoredPref(p: ThemePref) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_KEY, p);
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
}
/** Só o app instalado usa (a web resolve com matchMedia). */
export const systemScheme = (): string | null => null;
export const initialNativeMode = (): ThemeMode => 'dark';
