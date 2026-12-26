import { Platform } from 'react-native';

/**
 * Design tokens do FOMO — fonte única de cor, espaço, raio, tipografia e movimento.
 * Nenhum componente deve usar hex/números mágicos fora deste arquivo.
 *
 * Linguagem visual v3 (redesign "letreiro", nov/2026 — ver docs/design/GUIA.md):
 *  - uma fonte só (Archivo); sem mono, sem rótulos em CAIXA ALTA ESPAÇADA;
 *  - cor chapada, sem degradê; botão principal magenta com texto preto;
 *  - título de marca (caixa alta, largo) só em onboarding, login, 404 e Minha noite;
 *  - termômetro com cor fixa: Vazio · Tranquilo · Cheio · Lotado;
 *  - verde-limão = "verdadeiro agora" (ao vivo, confirmado, credibilidade, cheguei bem);
 *  - selecionado = branco com texto preto.
 */

import { brand, darkColors, heatDark, heatLight, lightColors } from './palette';
import { controlHeight, focusRing, minTouch, radius, spacing, typeScale, typeSpec, type TypeVariant } from './scale';
import { initialNativeMode } from './nativeScheme';
import type { ThemeMode } from './themeResolve';

export { brand, controlHeight, focusRing, minTouch, radius, spacing, typeScale };

/** Chaves que não mudam com o tema (marca e tinta sobre cor). */
const FIXED = new Set(['textOnAccent', 'textOnLive', 'accent', 'accentPink', 'accentPurple', 'brandGradient']);

type Tree = { [k: string]: string | Tree | readonly string[] };
const walk = (o: Tree, path: string[], fn: (path: string[], v: string) => void) => {
  for (const [k, v] of Object.entries(o)) {
    if (path.length === 0 && FIXED.has(k)) continue;
    if (typeof v === 'string') fn([...path, k], v);
    else if (!Array.isArray(v)) walk(v as Tree, [...path, k], fn);
  }
};
const varName = (path: string[]) => `--c-${path.join('-')}`;
function asVars(o: Tree, path: string[] = []): Tree {
  const out: Tree = {};
  for (const [k, v] of Object.entries(o)) {
    if (path.length === 0 && FIXED.has(k)) out[k] = v as string;
    else if (typeof v === 'string') out[k] = `var(${varName([...path, k])})`;
    else if (Array.isArray(v)) out[k] = v;
    else out[k] = asVars(v as Tree, [...path, k]);
  }
  return out;
}
/** Declarações CSS de um tema (para o <style> do tema na web). */
export function themeDeclarations(mode: 'dark' | 'light'): string {
  const parts: string[] = [];
  walk((mode === 'dark' ? darkColors : lightColors) as unknown as Tree, [], (p, v) => parts.push(`${varName(p)}:${v}`));
  return parts.join(';');
}
/** Cor real (não CSS var) do tema — para o que não entende var(): mapa, canvas. */
export const rawColors = { dark: darkColors, light: lightColors };

/**
 * App instalado: tema decidido uma vez, na abertura (preferência salva ou o sistema do aparelho). As cores entram
 * nos StyleSheet.create na carga dos módulos; trocar o tema recarrega o app (mode.ts). Na web é sempre 'dark' aqui
 * (lá quem troca é o atributo data-theme, sem recarregar).
 */
export const nativeMode: ThemeMode = Platform.OS === 'web' ? 'dark' : initialNativeMode();

/**
 * Cores usadas pelos componentes. Na web são variáveis CSS (o tema troca sem recarregar nada);
 * no app instalado, as cores do tema decidido na abertura.
 */
export const colors: typeof darkColors = Platform.OS === 'web'
  ? (asVars(darkColors as unknown as Tree) as unknown as typeof darkColors)
  : nativeMode === 'light' ? lightColors : darkColors;

/**
 * Cores da noite, para o que fica sempre escuro (sobre foto: stories, câmera). Na web são as mesmas variáveis
 * (quem escurece é o forceDark/data-theme); no app instalado, as cores escuras de verdade.
 */
export const nightColors: typeof darkColors = Platform.OS === 'web' ? colors : darkColors;

export function heatDeclarations(mode: 'dark' | 'light'): string {
  const h = mode === 'dark' ? heatDark : heatLight;
  return ([1, 2, 3, 4] as const).flatMap((l) => (['bg', 'fg', 'dot', 'ink'] as const).map((k) => `--h-${l}-${k}:${h[l][k]}`)).join(';');
}
export const heatScale: typeof heatDark = Platform.OS === 'web'
  ? (Object.fromEntries(([1, 2, 3, 4] as const).map((l) => [l, { label: heatDark[l].label, bg: `var(--h-${l}-bg)`, fg: `var(--h-${l}-fg)`, dot: `var(--h-${l}-dot)`, ink: `var(--h-${l}-ink)` }])) as unknown as typeof heatDark)
  : nativeMode === 'light' ? heatLight : heatDark;

/** Archivo (estática, gerada da variável). Cada peso é uma família — funciona igual no iOS, Android e web. */
export const fonts = {
  regular: 'Archivo-Regular',
  semibold: 'Archivo-SemiBold',
  bold: 'Archivo-Bold',
  extrabold: 'Archivo-ExtraBold',
  black: 'Archivo-Black',
  /** Título de marca: largura 112%, peso 900. */
  brand: 'ArchivoExpanded-Black',
} as const;

const f = (family: string) => ({ fontFamily: `${family}, Archivo, system-ui, sans-serif` }) as const;
const fam = Platform.OS === 'web' ? f : (family: string) => ({ fontFamily: family });

const WEIGHT_FONT = {
  regular: fonts.regular,
  semibold: fonts.semibold,
  bold: fonts.bold,
  extrabold: fonts.extrabold,
  black: fonts.black,
  expanded: fonts.brand,
} as const;

type TextStyleSpec = { fontSize: number; lineHeight: number; letterSpacing: number; fontFamily: string; textTransform?: 'uppercase' };
/**
 * Tipografia (R0): sete tamanhos (44, 34, 22, 16, 15, 13, 12), uma fonte só, frases normais.
 * Largura expandida só de 22 para cima. Fonte: src/theme/scale.ts.
 */
export const typography = Object.fromEntries(
  (Object.keys(typeSpec) as TypeVariant[]).map((k) => {
    const t = typeSpec[k] as (typeof typeSpec)[TypeVariant] & { upper?: boolean };
    const style: TextStyleSpec = { fontSize: t.size, lineHeight: t.line, letterSpacing: t.tracking, ...fam(WEIGHT_FONT[t.weight]) };
    if (t.upper) style.textTransform = 'uppercase';
    return [k, style];
  }),
) as Record<TypeVariant, TextStyleSpec>;

export type TypographyVariant = TypeVariant;

export const motion = {
  fast: 150,
  base: 220,
  slow: 320,
  /** Atraso entre itens de lista que entram em cascata (máx. ~8 itens). */
  stagger: 45,
  /** Molas: `snappy` para toques, `soft` para entradas/indicadores, `bouncy` para recompensas (+XP, curtida). */
  spring: {
    snappy: { damping: 20, stiffness: 420, mass: 0.6 },
    soft: { damping: 22, stiffness: 220, mass: 0.9 },
    bouncy: { damping: 9, stiffness: 260, mass: 0.7 },
  },
} as const;

/** Alvo de toque padrão dos botões de ícone (≥ minTouch, que é 44). */
export const hitTarget = 48;

/** Altura reservada para a barra inferior fixa (conteúdo rolável precisa de paddingBottom). */
export const TAB_BAR_SPACE = 96;

export const tokens = { colors, spacing, radius, typography, motion, hitTarget, minTouch, controlHeight, typeScale } as const;
export type Tokens = typeof tokens;
