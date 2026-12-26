/**
 * Escalas do FOMO (R0), sem dependências: tipografia, raios, espaço e alvos de toque.
 * tokens.ts monta os estilos a partir daqui; scripts/design-tokens.test.mjs confere as regras.
 */

/** Os sete tamanhos de letra do app. Nenhum outro tamanho em componente migrado. */
export const typeScale = {
  /** 44 · número ou palavra de impacto (Lotado), título de marca. */
  display: 44,
  /** 34 · título de tela. */
  title: 34,
  /** 22 · título de seção grande, nome em destaque. */
  heading: 22,
  /** 16 · nome de item, título curto. */
  item: 16,
  /** 15 · corpo e botões. */
  body: 15,
  /** 13 · apoio: bairro, distância, legenda, chip. */
  support: 13,
  /** 12 · rótulo pequeno, contador. */
  label: 12,
} as const;

export const TYPE_SIZES: readonly number[] = Object.values(typeScale);

/** Largura expandida da Archivo só a partir deste tamanho (títulos). Abaixo, largura normal. */
export const EXPANDED_FROM = typeScale.heading;

type Weight = 'regular' | 'semibold' | 'bold' | 'extrabold' | 'black' | 'expanded';

/**
 * Variantes de texto. Os nomes antigos continuam (o app inteiro usa), mas agora cada um cai num
 * dos sete tamanhos. `small` é novo (12).
 */
export const typeSpec = {
  /** Título de marca (onboarding, login, 404, Minha noite): caixa alta, largo, 900. */
  brand: { size: typeScale.display, line: 46, tracking: -0.6, weight: 'expanded', upper: true },
  /** Título de impacto. */
  hero: { size: typeScale.title, line: 38, tracking: -0.6, weight: 'expanded' },
  /** Título de aba e de tela (Feed, Quero ir). */
  display: { size: typeScale.title, line: 38, tracking: -0.5, weight: 'expanded' },
  /** Título de tela interna e de seção grande. */
  title: { size: typeScale.heading, line: 27, tracking: -0.3, weight: 'expanded' },
  /** Nome de item, título curto: largura normal (expandida só a partir de 22). */
  headline: { size: typeScale.item, line: 21, tracking: -0.1, weight: 'extrabold' },
  /** Título de seção pequeno. */
  section: { size: typeScale.body, line: 20, tracking: 0, weight: 'extrabold' },
  body: { size: typeScale.body, line: 21, tracking: 0, weight: 'regular' },
  bodyStrong: { size: typeScale.body, line: 21, tracking: 0, weight: 'bold' },
  caption: { size: typeScale.support, line: 18, tracking: 0, weight: 'regular' },
  label: { size: typeScale.support, line: 17, tracking: 0, weight: 'semibold' },
  /** Antigo "mono": rótulo de seção em frase normal. */
  mono: { size: typeScale.support, line: 18, tracking: 0, weight: 'semibold' },
  /** Rótulo pequeno, contador, selo. */
  small: { size: typeScale.label, line: 16, tracking: 0.1, weight: 'semibold' },
} as const satisfies Record<string, { size: number; line: number; tracking: number; weight: Weight; upper?: boolean }>;

export type TypeVariant = keyof typeof typeSpec;

/** Raios: um valor por papel. sm/md/lg/xl ficam por compatibilidade com telas ainda não migradas. */
export const radius = {
  /** 6 · selo. */
  badge: 6,
  /** 12 · chip e filtro. */
  chip: 12,
  /** 14 · botão de ícone e controle pequeno. */
  control: 14,
  /** 16 · botão. */
  button: 16,
  /** 20 · cartão. */
  card: 20,
  /** 24 · folha (bottom sheet). */
  sheet: 24,
  pill: 999,
  // compat
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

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

/** Alvo mínimo de toque (WCAG 2.5.5 / Apple HIG 44pt). Nenhum controle migrado fica abaixo. */
export const minTouch = 44;

/** Alturas de controle. */
export const controlHeight = {
  /** Botão principal e barra de ação. */
  lg: 52,
  /** Botão compacto, botão de ícone. */
  md: 44,
  /** Parte VISÍVEL do chip; a área de toque continua 44. */
  chip: 36,
} as const;

/** Anel de foco do teclado. */
export const focusRing = { width: 3, offset: 2 } as const;
