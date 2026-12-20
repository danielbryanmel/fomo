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

/** Cores da marca. */
export const brand = {
  black: '#0A0A0B',
  white: '#F4F1F6',
  magenta: '#E0338F',
  violeta: '#8A3FFC',
  lima: '#D9FF42',
  // compat (nomes antigos)
  pink: '#E0338F',
  pinkVivid: '#E0338F',
  purple: '#8A3FFC',
  highlight: '#F4F1F6',
} as const;

/** Tipos de cor como string (não o literal do hex), para o tema claro caber no mesmo formato. */
type Widen<T> = T extends string ? string : T extends readonly unknown[] ? T : { [K in keyof T]: Widen<T[K]> };
const widen = <T,>(x: T) => x as Widen<T>;

/** Tema noturno (padrão). */
const darkColors = widen({
  background: brand.black,
  surface: '#151417',
  surfaceRaised: '#1E1D22',
  border: '#2A2930',
  borderStrong: '#3A3842',

  text: brand.white,
  textSecondary: '#A9A3B2',
  /** Terciário (meta, idade, dica). 5,54:1 no fundo e 4,69:1 em surfaceRaised (o antigo #6E6877 dava 3,68 e reprovava). */
  textMuted: '#8B8594',
  /** Texto/ícone na cor da marca (magenta e violeta chapados não passam 4,5:1 como texto pequeno). */
  magentaInk: '#E85AA3',
  violetInk: '#A57BFF',
  /** Texto de chip não selecionado. */
  chipText: '#D9D4DE',
  /** Texto sobre magenta/lima/branco: preto (igual nos dois temas). */
  textOnAccent: brand.black,
  textOnLive: brand.black,

  accent: brand.magenta,
  accentPink: brand.magenta,
  accentPurple: brand.violeta,
  /** Sem degradê no redesign: mantido só por compatibilidade (todas as cores iguais = chapado). */
  brandGradient: [brand.magenta, brand.magenta, brand.magenta] as const,

  /** "Verdadeiro agora" como preenchimento (selo, botão, barra). */
  live: brand.lima,
  /** "Verdadeiro agora" como texto/ícone/ponto: no tema claro vira um verde-oliva legível. */
  liveInk: brand.lima,

  /** Termômetro (lotação 1–4) — mesma cor no mapa, lista, feed, story e grupos. */
  heat: {
    none: '#4A4552',
    1: '#4A4552', // vazio
    2: brand.violeta, // tranquilo
    3: brand.magenta, // cheio
    4: brand.lima, // lotado
  },

  /** Selecionado: fundo branco, texto preto (no claro, o inverso). */
  selected: brand.white,
  onSelected: brand.black,

  success: brand.lima,
  warning: '#F5B93D',
  danger: '#FF5A5F',

  signal: {
    popularity: '#A9A3B2',
    experience: brand.violeta,
    credibility: brand.lima,
  },

  /** Fundos de avatar sem foto. */
  tint: { 0: '#3A2340', 1: '#2A2346', 2: '#3D2233', 3: '#22303F', 4: '#33283F' },

  overlay: 'rgba(10,10,11,0.82)',
  glass: 'rgba(21,20,23,0.92)',
  pressed: 'rgba(255,255,255,0.06)',
});

/** Tema claro: mesma marca, papel #F4F1F6 no lugar do preto, tinta preta no lugar do branco. */
const lightColors: typeof darkColors = {
  background: brand.white,
  surface: '#FFFFFF',
  surfaceRaised: '#E9E5EE',
  border: '#DDD8E3',
  borderStrong: '#C6C0CE',

  text: brand.black,
  textSecondary: '#57515F',
  textMuted: '#686272',
  magentaInk: '#B8186F',
  violetInk: '#6A24D9',
  chipText: '#2C2833',
  textOnAccent: brand.black,
  textOnLive: brand.black,

  accent: brand.magenta,
  accentPink: brand.magenta,
  accentPurple: brand.violeta,
  brandGradient: [brand.magenta, brand.magenta, brand.magenta] as const,

  live: brand.lima,
  liveInk: '#4C7300',

  heat: { none: '#C6C0CE', 1: '#C6C0CE', 2: brand.violeta, 3: brand.magenta, 4: '#B8E000' },

  selected: brand.black,
  onSelected: brand.white,

  success: '#4C7300',
  warning: '#B97800',
  danger: '#D8283A',

  signal: { popularity: '#57515F', experience: brand.violeta, credibility: '#4C7300' },

  tint: { 0: '#F1D3E3', 1: '#DDD3F7', 2: '#F6D6DC', 3: '#D3E2F1', 4: '#E5DAF0' },

  overlay: 'rgba(10,10,11,0.55)',
  glass: 'rgba(255,255,255,0.94)',
  pressed: 'rgba(10,10,11,0.06)',
};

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
 * Cores usadas pelos componentes. Na web são variáveis CSS (o tema troca sem recarregar nada);
 * no app nativo, por enquanto, o tema noturno.
 */
export const colors: typeof darkColors = Platform.OS === 'web' ? (asVars(darkColors as unknown as Tree) as unknown as typeof darkColors) : darkColors;

/** Escala de lotação (rótulo + cores da etiqueta). `ink` = cor do texto da lotação sobre o fundo do app. */
const heatDark = widen({
  1: { label: 'Vazio', bg: '#2A2930', fg: '#A9A3B2', dot: '#4A4552', ink: '#A9A3B2' },
  2: { label: 'Tranquilo', bg: brand.violeta, fg: brand.white, dot: brand.violeta, ink: '#A57BFF' },
  3: { label: 'Cheio', bg: brand.magenta, fg: brand.black, dot: brand.magenta, ink: brand.magenta },
  4: { label: 'Lotado', bg: brand.lima, fg: brand.black, dot: brand.lima, ink: brand.lima },
});
const heatLight: typeof heatDark = {
  1: { label: 'Vazio', bg: '#E4E0E9', fg: '#57515F', dot: '#B5AEBE', ink: '#57515F' },
  2: { label: 'Tranquilo', bg: brand.violeta, fg: brand.white, dot: brand.violeta, ink: '#6A24D9' },
  3: { label: 'Cheio', bg: brand.magenta, fg: brand.black, dot: brand.magenta, ink: '#B8186F' },
  4: { label: 'Lotado', bg: brand.lima, fg: brand.black, dot: '#9BC400', ink: '#4C7300' },
};
export function heatDeclarations(mode: 'dark' | 'light'): string {
  const h = mode === 'dark' ? heatDark : heatLight;
  return ([1, 2, 3, 4] as const).flatMap((l) => (['bg', 'fg', 'dot', 'ink'] as const).map((k) => `--h-${l}-${k}:${h[l][k]}`)).join(';');
}
export const heatScale: typeof heatDark = Platform.OS === 'web'
  ? (Object.fromEntries(([1, 2, 3, 4] as const).map((l) => [l, { label: heatDark[l].label, bg: `var(--h-${l}-bg)`, fg: `var(--h-${l}-fg)`, dot: `var(--h-${l}-dot)`, ink: `var(--h-${l}-ink)` }])) as unknown as typeof heatDark)
  : heatDark;

export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  /** Selo numérico. */
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  /** Bloco "Agora". */
  block: 20,
  xl: 24,
  pill: 999,
} as const;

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

/** Tipografia: uma fonte só, frases normais (sem caixa alta espaçada). */
export const typography = {
  /** Título de marca (onboarding, login, 404, Minha noite): caixa alta, larga, 900. Demais títulos: largos em frase normal. */
  brand: { fontSize: 42, lineHeight: 43, letterSpacing: -0.6, textTransform: 'uppercase', ...fam(fonts.brand) },
  hero: { fontSize: 36, lineHeight: 40, letterSpacing: -0.6, ...fam(fonts.brand) },
  /** Título de aba (Feed, Quero ir). */
  display: { fontSize: 28, lineHeight: 33, letterSpacing: -0.5, ...fam(fonts.brand) },
  /** Título de tela interna. */
  title: { fontSize: 21, lineHeight: 26, letterSpacing: -0.3, ...fam(fonts.brand) },
  headline: { fontSize: 17, lineHeight: 22, letterSpacing: -0.2, ...fam(fonts.brand) },
  body: { fontSize: 15, lineHeight: 21, ...fam(fonts.regular) },
  bodyStrong: { fontSize: 15, lineHeight: 21, ...fam(fonts.bold) },
  caption: { fontSize: 13, lineHeight: 18, ...fam(fonts.regular) },
  label: { fontSize: 13, lineHeight: 17, ...fam(fonts.semibold) },
  /** Antigo "mono": agora rótulo de seção em frase normal (15/800). */
  mono: { fontSize: 13, lineHeight: 18, ...fam(fonts.semibold) },
  /** Título de seção. */
  section: { fontSize: 15, lineHeight: 20, ...fam(fonts.extrabold) },

  // Escala FOMO 2.0 (docs de design v4). Adicionada sem mudar as variantes acima.
  /** Nome do lugar na ficha. */
  titleXl: { fontSize: 28, lineHeight: 32, letterSpacing: -0.5, ...fam(fonts.brand) },
  /** Nome no cartão. */
  titleL: { fontSize: 22, lineHeight: 26, letterSpacing: -0.3, ...fam(fonts.brand) },
  /** Título de seção (Archivo 800). */
  titleM: { fontSize: 17, lineHeight: 22, letterSpacing: -0.2, ...fam(fonts.extrabold) },
  bodyL: { fontSize: 16, lineHeight: 22, ...fam(fonts.regular) },
  /** Mínimo do app: idade, contagem. */
  captionStrong: { fontSize: 12, lineHeight: 16, ...fam(fonts.semibold) },
  /** Só selo numérico (cluster, amigos). */
  micro: { fontSize: 11, lineHeight: 14, ...fam(fonts.bold) },
  /** Estado ao vivo (Tranquilo, Cheio, Lotado) em lista, folha e ficha. */
  statusList: { fontSize: 13, lineHeight: 17, ...fam(fonts.extrabold) },
  statusSheet: { fontSize: 20, lineHeight: 24, ...fam(fonts.black) },
  statusHero: { fontSize: 34, lineHeight: 38, letterSpacing: -0.6, ...fam(fonts.brand) },
} as const;

export type TypographyVariant = keyof typeof typography;

export const motion = {
  fast: 150,
  base: 220,
  slow: 320,
  /** Atraso entre itens de lista que entram em cascata (máx. ~8 itens). */
  stagger: 45,
  /** Durações FOMO 2.0 (ms). `pulse` só no halo de Lotado; com reduzir movimento, nenhum loop. */
  duration: { micro: 120, base: 200, enter: 280, exit: 180, camera: 500, state: 400, ping: 600, pulse: 2400 },
  /** Curvas cúbicas [x1, y1, x2, y2] (Easing.bezier(...c) / cubic-bezier na web). */
  easing: {
    standard: [0.2, 0, 0, 1],
    enter: [0.05, 0.7, 0.1, 1],
    exit: [0.3, 0, 0.8, 0.15],
  },
  /** Molas: `snappy` para toques, `soft` para entradas/indicadores, `bouncy` para recompensas (+XP, curtida). */
  spring: {
    snappy: { damping: 20, stiffness: 420, mass: 0.6 },
    soft: { damping: 22, stiffness: 220, mass: 0.9 },
    bouncy: { damping: 9, stiffness: 260, mass: 0.7 },
  },
} as const;

/** Alvo mínimo de toque (Apple HIG 44pt / Material 48dp). */
export const hitTarget = 48;

/** Altura reservada para a barra inferior fixa (conteúdo rolável precisa de paddingBottom). */
export const TAB_BAR_SPACE = 96;

export const tokens = { colors, spacing, radius, typography, motion, hitTarget } as const;
export type Tokens = typeof tokens;
