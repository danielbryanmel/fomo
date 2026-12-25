/**
 * Tema claro/escuro. Na web, as cores são variáveis CSS: trocar o tema é trocar o atributo
 * data-theme do <html> (nada recarrega). No app instalado as cores são decididas na abertura (tokens.ts):
 * trocar recarrega o app, e "sistema" segue o aparelho na próxima abertura.
 * Preferência salva no aparelho; "sistema" segue o celular.
 */
import { reloadAppAsync } from 'expo';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { readStoredPref, systemScheme, writeStoredPref } from './nativeScheme';
import { needsReload, type ThemeMode, type ThemePref } from './themeResolve';
import { focusRing, heatDeclarations, nativeMode, rawColors, themeDeclarations } from './tokens';

export type { ThemeMode, ThemePref };
const listeners = new Set<(m: ThemeMode) => void>();
const web = Platform.OS === 'web' && typeof document !== 'undefined';

let pref: ThemePref = readStoredPref();
const media = web && typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;
const resolve = (p: ThemePref): ThemeMode => (p === 'system' ? (media?.matches ? 'light' : 'dark') : p);
// app instalado: o tema em uso é o que foi gravado nos estilos na abertura
let mode: ThemeMode = web ? resolve(pref) : nativeMode;

function apply() {
  if (!web) return;
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
  const bg = rawColors[mode].background;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  document.body.style.backgroundColor = bg;
  listeners.forEach((fn) => fn(mode));
}

/** Injeta as variáveis dos dois temas (uma vez) e aplica o tema salvo. Chamar no início do app. */
export function installTheme() {
  if (!web || document.getElementById('fomo-theme')) return;
  const st = document.createElement('style');
  st.id = 'fomo-theme';
  // [data-theme] em qualquer elemento: dá para forçar escuro numa área (stories e câmera ficam sempre escuros)
  st.textContent =
    `:root,[data-theme="dark"]{${themeDeclarations('dark')};${heatDeclarations('dark')}}` +
    `[data-theme="light"]{${themeDeclarations('light')};${heatDeclarations('light')}}` +
    '[data-noselect],[data-noselect] *:not(input):not(textarea){-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
    '[data-noselect] img{-webkit-user-drag:none;pointer-events:none}' +
    // anel de foco só para teclado (R0): componentes marcam data-focusring
    `[data-focusring]:focus{outline:none}[data-focusring]:focus-visible{outline:${focusRing.width}px solid var(--c-focus)!important;outline-offset:${focusRing.offset}px}`;
  document.head.appendChild(st);
  media?.addEventListener?.('change', () => {
    if (pref !== 'system') return;
    mode = resolve(pref);
    apply();
  });
  apply();
}

export const themePref = () => pref;
export const themeMode = () => mode;
export function setThemePref(p: ThemePref) {
  pref = p;
  writeStoredPref(p);
  if (!web) {
    // as cores do app instalado foram fixadas na abertura: só recarrega se o tema muda de verdade
    if (needsReload(mode, p, systemScheme())) setTimeout(() => void reloadAppAsync('tema').catch(() => {}), 250);
    return;
  }
  mode = resolve(p);
  apply();
}
/** Tema em uso agora; re-renderiza quando muda (mapa, canvas, barra de status). */
export function useThemeMode(): ThemeMode {
  const [m, setM] = useState(mode);
  useEffect(() => {
    listeners.add(setM);
    return () => void listeners.delete(setM);
  }, []);
  return m;
}
