/**
 * Tema claro/escuro. Na web, as cores são variáveis CSS: trocar o tema é trocar o atributo
 * data-theme do <html> (nada recarrega). Preferência salva no aparelho; "sistema" segue o celular.
 */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { focusRing, heatDeclarations, rawColors, themeDeclarations } from './tokens';

export type ThemePref = 'system' | 'dark' | 'light';
export type ThemeMode = 'dark' | 'light';
const KEY = 'fomo.theme.v1';
const listeners = new Set<(m: ThemeMode) => void>();
const web = Platform.OS === 'web' && typeof document !== 'undefined';

function readPref(): ThemePref {
  try {
    const v = web ? localStorage.getItem(KEY) : null;
    return v === 'dark' || v === 'light' || v === 'system' ? v : 'dark';
  } catch {
    return 'dark';
  }
}
let pref: ThemePref = readPref();
const media = web && typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;
const resolve = (p: ThemePref): ThemeMode => (p === 'system' ? (media?.matches ? 'light' : 'dark') : p);
let mode: ThemeMode = resolve(pref);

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
  try {
    if (web) localStorage.setItem(KEY, p);
  } catch {
    /* sem armazenamento: vale só nesta sessão */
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
