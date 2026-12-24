/**
 * Paleta do FOMO sem dependências (nada de react-native): o app importa por tokens.ts e os
 * testes de contraste (scripts/contrast.test.mjs) importam direto daqui.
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
export const darkColors = widen({
  background: brand.black,
  surface: '#151417',
  surfaceRaised: '#1E1D22',
  /** Folha sobre o mapa (Agora, busca, Tô aqui): um degrau abaixo de surface, sem sombra. */
  surfaceSheet: '#121114',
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

  /**
   * Três níveis de lugar no mapa (FOMO 2.0):
   *  - base: importado e nunca confirmado (ponto pequeno, sem nome até o zoom 16);
   *  - known: curado ou confirmado pela galera, sem relato agora (anel + glifo);
   *  - ao vivo: cor da lotação (heat). Base e known passam 3:1 contra o fundo.
   */
  pin: { base: '#6E6877', known: '#A9A3B2', knownFill: '#1E1D22' },

  overlay: 'rgba(10,10,11,0.82)',
  glass: 'rgba(21,20,23,0.92)',
  pressed: 'rgba(255,255,255,0.06)',
});

/** Tema claro: mesma marca, papel #F4F1F6 no lugar do preto, tinta preta no lugar do branco. */
export const lightColors: typeof darkColors = {
  background: brand.white,
  surface: '#FFFFFF',
  surfaceRaised: '#E9E5EE',
  surfaceSheet: '#FBFAFC',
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

  pin: { base: '#8A8494', known: '#57515F', knownFill: '#FFFFFF' },

  overlay: 'rgba(10,10,11,0.55)',
  glass: 'rgba(255,255,255,0.94)',
  pressed: 'rgba(10,10,11,0.06)',
};

/** Escala de lotação (rótulo + cores da etiqueta). `ink` = cor do texto da lotação sobre o fundo do app. */
/** Tranquilo: texto branco puro (5,0:1) porque o #F4F1F6 dava 4,47:1 no violeta. Lotado no claro: ponto #6E8C00 (3,46:1). */
export const heatDark = widen({
  1: { label: 'Vazio', bg: '#2A2930', fg: '#A9A3B2', dot: '#4A4552', ink: '#A9A3B2' },
  2: { label: 'Tranquilo', bg: brand.violeta, fg: '#FFFFFF', dot: brand.violeta, ink: '#A57BFF' },
  3: { label: 'Cheio', bg: brand.magenta, fg: brand.black, dot: brand.magenta, ink: brand.magenta },
  4: { label: 'Lotado', bg: brand.lima, fg: brand.black, dot: brand.lima, ink: brand.lima },
});
export const heatLight: typeof heatDark = {
  1: { label: 'Vazio', bg: '#E4E0E9', fg: '#57515F', dot: '#B5AEBE', ink: '#57515F' },
  2: { label: 'Tranquilo', bg: brand.violeta, fg: '#FFFFFF', dot: brand.violeta, ink: '#6A24D9' },
  3: { label: 'Cheio', bg: brand.magenta, fg: brand.black, dot: brand.magenta, ink: '#B8186F' },
  4: { label: 'Lotado', bg: brand.lima, fg: brand.black, dot: '#6E8C00', ink: '#4C7300' },
};
