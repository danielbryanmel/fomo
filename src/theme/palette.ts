/**
 * Paleta do FOMO (R0 · Letreiro 2 refinado), sem dependências: o app importa por tokens.ts e os
 * testes de contraste (scripts/design-tokens.test.mjs) importam direto daqui.
 *
 * Papéis fixos das cores de marca:
 *  - rosa (magenta) = ação principal da noite e o estado "Cheio";
 *  - lima = o que está acontecendo agora e o estado "Lotado";
 *  - violeta = social e o estado "Tranquilo".
 * Profundidade vem de camadas e de borda de 1 px, nunca de degradê.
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

/**
 * Tema noturno (padrão). Quatro camadas de grafite, da mais funda à mais alta:
 * background → surface → surfaceRaised → surfaceHigh.
 */
export const darkColors = widen({
  background: brand.black, // camada 0
  surface: '#141317', // camada 1: cartões, folhas
  surfaceRaised: '#1C1B20', // camada 2: controles e cartões dentro de cartões
  surfaceHigh: '#2A2930', // camada 3: estado pressionado/selecionado discreto, trilhos
  border: '#2A2930',
  borderStrong: '#3A3842',
  /** Borda de 1 px que separa camadas próximas (cartão sobre o fundo). */
  borderSubtle: 'rgba(255,255,255,0.07)',

  text: brand.white,
  textSecondary: '#A9A3B2',
  /** Terciário (meta, dica). 5,5:1 no fundo; o antigo #6E6877 dava 3,7:1 e reprovava. */
  textMuted: '#8B8594',
  /** Rosa e violeta como TEXTO pequeno: tons que passam 4,5:1 nas camadas 0–2. */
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
  /** Rosa pressionado: mais claro, para o texto preto continuar acima de 4,5:1. */
  accentPressed: '#EC64AC',
  /** Sem degradê: mantido só por compatibilidade (todas as cores iguais = chapado). */
  brandGradient: [brand.magenta, brand.magenta, brand.magenta] as const,

  /** "Verdadeiro agora" como preenchimento (selo, botão, barra). */
  live: brand.lima,
  livePressed: '#E6FF80',
  /** "Verdadeiro agora" como texto/ícone/ponto. */
  liveInk: brand.lima,
  /** Borda de cartão ao vivo. */
  liveBorder: 'rgba(217,255,66,0.45)',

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
  selectedPressed: '#D9D4DE',

  /** Anel de foco do teclado (3 px, afastado 2 px do controle). */
  focus: brand.white,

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
   * Três níveis de lugar no mapa (E1/D0): base = importado e nunca confirmado (ponto pequeno);
   * known = curado ou confirmado, sem relato agora (anel + glifo); ao vivo = cor da lotação (heat).
   */
  pin: { base: '#6E6877', known: '#A9A3B2', knownFill: '#1C1B20' },

  overlay: 'rgba(10,10,11,0.82)',
  glass: 'rgba(20,19,23,0.92)',
  pressed: 'rgba(255,255,255,0.06)',
});

/**
 * Tema claro: não é o escuro invertido. A hierarquia é a mesma (o que importa se destaca, o que é
 * apoio recua), mas a profundidade funciona como de dia: o cartão (surface) é a camada MAIS CLARA,
 * branca sobre o papel, separada por borda; controles (surfaceRaised) e trilhos (surfaceHigh) ficam
 * um pouco mais escuros que o papel, como peças embutidas. Rosa e violeta como texto escurecem.
 */
export const lightColors: typeof darkColors = {
  background: brand.white,
  surface: '#FFFFFF',
  surfaceRaised: '#ECE8F0',
  surfaceHigh: '#E0DBE6',
  border: '#DDD8E3',
  borderStrong: '#C6C0CE',
  borderSubtle: 'rgba(10,10,11,0.08)',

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
  accentPressed: '#EC64AC',
  brandGradient: [brand.magenta, brand.magenta, brand.magenta] as const,

  live: brand.lima,
  livePressed: '#E6FF80',
  liveInk: '#4C7300',
  liveBorder: 'rgba(76,115,0,0.55)',

  heat: { none: '#C6C0CE', 1: '#C6C0CE', 2: brand.violeta, 3: brand.magenta, 4: '#B8E000' },

  selected: brand.black,
  onSelected: brand.white,
  selectedPressed: '#2C2833',

  focus: brand.black,

  success: '#4C7300',
  warning: '#B97800',
  /** Vermelho de texto: o antigo #D8283A dava 4,3:1 no papel. */
  danger: '#C21F33',

  signal: { popularity: '#57515F', experience: brand.violeta, credibility: '#4C7300' },

  tint: { 0: '#F1D3E3', 1: '#DDD3F7', 2: '#F6D6DC', 3: '#D3E2F1', 4: '#E5DAF0' },

  pin: { base: '#8A8494', known: '#57515F', knownFill: '#FFFFFF' },

  overlay: 'rgba(10,10,11,0.55)',
  glass: 'rgba(255,255,255,0.94)',
  pressed: 'rgba(10,10,11,0.06)',
};

/** Escala de lotação (rótulo + cores da etiqueta). `ink` = cor do texto da lotação sobre o fundo do app. */
/** Tranquilo: branco puro (5,0:1); o #F4F1F6 dava 4,47:1 no violeta. */
export const heatDark = widen({
  1: { label: 'Vazio', bg: '#2A2930', fg: '#A9A3B2', dot: '#4A4552', ink: '#A9A3B2' },
  2: { label: 'Tranquilo', bg: brand.violeta, fg: '#FFFFFF', dot: brand.violeta, ink: '#A57BFF' },
  // R1.1: texto "Cheio" em rosa mais claro: o magenta da marca dava 4,4:1 na folha e 4,1:1 nos cartões (axe color-contrast).
  // O ponto e o fundo continuam no magenta da marca.
  3: { label: 'Cheio', bg: brand.magenta, fg: brand.black, dot: brand.magenta, ink: '#F05AA5' },
  4: { label: 'Lotado', bg: brand.lima, fg: brand.black, dot: brand.lima, ink: brand.lima },
});
export const heatLight: typeof heatDark = {
  1: { label: 'Vazio', bg: '#E4E0E9', fg: '#57515F', dot: '#B5AEBE', ink: '#57515F' },
  2: { label: 'Tranquilo', bg: brand.violeta, fg: '#FFFFFF', dot: brand.violeta, ink: '#6A24D9' },
  3: { label: 'Cheio', bg: brand.magenta, fg: brand.black, dot: brand.magenta, ink: '#B8186F' },
  4: { label: 'Lotado', bg: brand.lima, fg: brand.black, dot: '#9BC400', ink: '#4C7300' },
};
