/**
 * Glifos de categoria do FOMO 2.0 ("a forma identifica o lugar, a cor representa o movimento").
 * Grade 24×24, traço 2, ponta e junção arredondadas — mesma família do Lucide usado no resto do app.
 * Cada glifo tem um detalhe-assinatura no estilo "letreiro": canudo no copo, brilho no globo,
 * baqueta no surdo, picote e estrela no ingresso, grade no microfone, lua no rooftop,
 * espuma no chope e copo americano com garrafa no boteco.
 *
 * Fonte dos traços: src/features/categories/glyphs.ts (E2), a partir do protótipo aprovado. Não usar foto de terceiros.
 */
import type { ReactElement } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import type { VenueKind } from '@/types/domain';
import { colors } from '@/theme';

import { GLYPH_MARKUP, type GlyphKind as AnyGlyph } from '@/features/categories/glyphs';
import { CATEGORY } from '@/features/categories/catalog';

/** Ícones de categoria (sem o marcador genérico). Fonte única: src/features/categories/glyphs.ts (E2). */
export type GlyphKind = Exclude<AnyGlyph, 'ponto'>;

export const GLYPH_KINDS: readonly GlyphKind[] = ['bar', 'boteco', 'pub', 'balada', 'rooftop', 'samba', 'musica_ao_vivo', 'casa_de_show', 'restaurante'];

export const GLYPH_LABEL: Record<GlyphKind | 'ponto', string> = {
  ...(Object.fromEntries(GLYPH_KINDS.map((k) => [k, CATEGORY[k].label])) as Record<GlyphKind, string>),
  ponto: 'Ponto de encontro',
};

/** Tipo de lugar do banco → glifo. */
export const GLYPH_FOR_VENUE: Record<VenueKind, GlyphKind | 'ponto'> = {
  bar: 'bar',
  balada: 'balada',
  samba: 'samba',
  pub: 'pub',
  casa_de_show: 'casa_de_show',
  ponto: 'ponto',
};

const NUM = new Set(['cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height']);
const TAG = { path: Path, circle: Circle, ellipse: Ellipse, rect: Rect } as const;

/** Converte o SVG-texto da família em elementos do react-native-svg (sem SvgXml: a capa usa os mesmos traços). */
function toElements(markup: string): ReactElement[] {
  const out: ReactElement[] = [];
  const re = /<(path|circle|ellipse|rect)\s([^>]*?)\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markup))) {
    const props: Record<string, string | number> = {};
    for (const a of m[2]!.matchAll(/([\w-]+)="([^"]*)"/g)) props[a[1]!] = NUM.has(a[1]!) ? Number(a[2]) : a[2]!;
    const El = TAG[m[1] as keyof typeof TAG] as unknown as (p: Record<string, unknown>) => ReactElement;
    out.push(<El key={out.length} {...props} />);
  }
  return out;
}

/** Traços de cada glifo (filhos do <Svg> 24×24). Exportado para a capa ilustrada reaproveitar. */
export const GLYPH_SHAPES: Record<GlyphKind | 'ponto', ReactElement[]> = Object.fromEntries(
  (Object.keys(GLYPH_MARKUP) as AnyGlyph[]).map((k) => [k, toElements(GLYPH_MARKUP[k])]),
) as Record<GlyphKind | 'ponto', ReactElement[]>;

/** Aceita um glifo ou um tipo de lugar do banco. */
export function glyphFor(kind: GlyphKind | VenueKind | null | undefined): GlyphKind | 'ponto' {
  if (!kind) return 'ponto';
  if (kind !== 'ponto' && kind in GLYPH_MARKUP) return kind as GlyphKind;
  return GLYPH_FOR_VENUE[kind as VenueKind] ?? 'ponto';
}

type Props = {
  kind: GlyphKind | VenueKind | null | undefined;
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** Rótulo lido pelo leitor de tela. Padrão: nome da categoria. */
  accessibilityLabel?: string;
  /** Quando o texto ao lado já diz a categoria: esconde o glifo do leitor de tela. */
  decorative?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function CategoryGlyph({ kind, size = 24, color = colors.text, strokeWidth = 2, accessibilityLabel, decorative, style }: Props) {
  const g = glyphFor(kind);
  const a11y = decorative
    ? ({ accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true } as const)
    : ({ accessible: true, accessibilityRole: 'image', accessibilityLabel: accessibilityLabel ?? GLYPH_LABEL[g] } as const);
  return (
    <View style={[{ width: size, height: size }, style]} {...a11y}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {GLYPH_SHAPES[g]}
      </Svg>
    </View>
  );
}
