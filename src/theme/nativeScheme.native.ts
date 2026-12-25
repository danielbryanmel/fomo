/**
 * App instalado: o tema é decidido NA ABERTURA, antes de qualquer StyleSheet existir (as cores ficam gravadas nos
 * estilos). Por isso a leitura é síncrona: o localStorage do expo-sqlite (o mesmo da sessão de login) e o
 * Appearance do sistema. Trocar o tema nas Configurações recarrega o app (mode.ts).
 */
import 'expo-sqlite/localStorage/install';
import { Appearance } from 'react-native';
import { parsePref, resolveMode, THEME_KEY, type ThemeMode, type ThemePref } from './themeResolve';

/** No app instalado, sem escolha salva, segue o sistema do aparelho. */
export const DEFAULT_PREF: ThemePref = 'system';

export function readStoredPref(): ThemePref {
  try {
    return parsePref(globalThis.localStorage?.getItem(THEME_KEY), DEFAULT_PREF);
  } catch {
    return DEFAULT_PREF;
  }
}
export function writeStoredPref(p: ThemePref) {
  try {
    globalThis.localStorage?.setItem(THEME_KEY, p);
  } catch {
    /* sem armazenamento: vale até fechar o app */
  }
}
export const systemScheme = (): string | null => Appearance.getColorScheme() ?? null;
export const initialNativeMode = (): ThemeMode => resolveMode(readStoredPref(), systemScheme());
