/**
 * Glifos de categoria do FOMO 2.0 ("a forma identifica o lugar, a cor representa o movimento").
 * Grade 24×24, traço 2, ponta e junção arredondadas — mesma família do Lucide usado no resto do app.
 * Cada glifo tem um detalhe-assinatura no estilo "letreiro": canudo no copo, brilho no globo,
 * baqueta no surdo, picote e estrela no ingresso, grade no microfone, lua no rooftop,
 * espuma no chope e copo americano com garrafa no boteco.
 *
 * Fonte dos traços: protótipo aprovado (proto/icons/*.svg). Não usar foto de terceiros.
 */
import type { ReactElement } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { MapPin } from 'lucide-react-native';
import type { VenueKind } from '@/types/domain';
import { colors } from '@/theme';

/** Glifos desenhados. `musica_ao_vivo`, `rooftop` e `boteco` ainda não existem como tipo no banco. */
export type GlyphKind = 'bar' | 'balada' | 'samba' | 'casa_de_show' | 'musica_ao_vivo' | 'rooftop' | 'pub' | 'boteco';

export const GLYPH_KINDS: readonly GlyphKind[] = ['bar', 'balada', 'samba', 'casa_de_show', 'musica_ao_vivo', 'rooftop', 'pub', 'boteco'];

export const GLYPH_LABEL: Record<GlyphKind | 'ponto', string> = {
  bar: 'Bar',
  balada: 'Balada',
  samba: 'Samba',
  casa_de_show: 'Casa de show',
  musica_ao_vivo: 'Música ao vivo',
  rooftop: 'Rooftop',
  pub: 'Pub',
  boteco: 'Restaurante e boteco',
  ponto: 'Ponto de encontro',
};

/** Tipo de lugar do banco → glifo. `ponto` não tem glifo próprio: usa o marcador do Lucide. */
export const GLYPH_FOR_VENUE: Record<VenueKind, GlyphKind | 'ponto'> = {
  bar: 'bar',
  balada: 'balada',
  samba: 'samba',
  pub: 'pub',
  casa_de_show: 'casa_de_show',
  ponto: 'ponto',
};

/** Traços de cada glifo (filhos do <Svg> 24×24). Exportado para a capa ilustrada reaproveitar. */
export const GLYPH_SHAPES: Record<GlyphKind, ReactElement[]> = {
  bar: [
    <Path key="a" d="M4 4.5h16l-8 9z" />,
    <Path key="b" d="M12 13.5V20" />,
    <Path key="c" d="M8 20h8" />,
    <Path key="d" d="M15.5 2.5 13 7" />,
    <Path key="e" d="M7.5 7.5h9" />,
  ],
  balada: [
    <Circle key="a" cx={11} cy={13.5} r={7} />,
    <Path key="b" d="M4 13.5h14" />,
    <Path key="c" d="M11 6.5c-2.6 2-2.6 12 0 14" />,
    <Path key="d" d="M11 6.5c2.6 2 2.6 12 0 14" />,
    <Path key="e" d="M11 2.5v4" />,
    <Path key="f" d="M19.5 2.5v4" />,
    <Path key="g" d="M17.5 4.5h4" />,
  ],
  samba: [
    <Ellipse key="a" cx={12} cy={9} rx={7.5} ry={2.8} />,
    <Path key="b" d="M4.5 9v8.2c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8V9" />,
    <Path key="c" d="m5.5 12.5 3.2 6 3.3-6 3.3 6 3.2-6" />,
    <Path key="d" d="M18.5 2 14 6.3" />,
  ],
  casa_de_show: [
    <Path key="a" d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v3a2.5 2.5 0 0 0 0 5v3a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-3a2.5 2.5 0 0 0 0-5v-3A1.5 1.5 0 0 1 4.5 5z" />,
    <Path key="b" d="M15.5 7.5v1" />,
    <Path key="c" d="M15.5 11.5v1" />,
    <Path key="d" d="M15.5 15.5v1" />,
    <Path key="e" d="m9.5 8.8 1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z" />,
  ],
  musica_ao_vivo: [
    <Rect key="a" x={8.5} y={2.5} width={7} height={11} rx={3.5} />,
    <Path key="b" d="M8.5 7h3" />,
    <Path key="c" d="M8.5 10h3" />,
    <Path key="d" d="M5 11a7 7 0 0 0 14 0" />,
    <Path key="e" d="M12 18v3.5" />,
    <Path key="f" d="M8.5 21.5h7" />,
  ],
  rooftop: [
    <Path key="a" d="M2.5 21.5h19" />,
    <Path key="b" d="M4.5 21.5V12h5v9.5" />,
    <Path key="c" d="M9.5 21.5V7.5h6v14" />,
    <Path key="d" d="M15.5 21.5V14h4v7.5" />,
    <Path key="e" d="M12 11v.01" />,
    <Path key="f" d="M12 15v.01" />,
    <Path key="g" d="M20.5 2.8a3.2 3.2 0 1 0 1.2 4.4 2.6 2.6 0 0 1-1.2-4.4z" />,
  ],
  pub: [
    <Path key="a" d="M5.5 8.5h9V19a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z" />,
    <Path key="b" d="M14.5 11h2.5a2 2 0 0 1 2 2v2.5a2 2 0 0 1-2 2h-2.5" />,
    <Path key="c" d="M5.5 8.5a2.5 2.5 0 0 1 1.8-4.2A3 3 0 0 1 12.6 4a2.5 2.5 0 0 1 1.9 4.5" />,
    <Path key="d" d="M8.5 12v5.5" />,
    <Path key="e" d="M11.5 12v5.5" />,
  ],
  boteco: [
    <Path key="a" d="M3.5 9.5h8l-1.3 11.5H4.8z" />,
    <Path key="b" d="M4.2 14h6.6" />,
    <Path key="c" d="M6.5 14v7" />,
    <Path key="d" d="M8.5 14v7" />,
    <Path key="e" d="M17 2.5h2v3.2l1.5 2.3v13h-5V8l1.5-2.3z" />,
    <Path key="f" d="M15.5 12.5h5" />,
  ],
};

/** Aceita um glifo ou um tipo de lugar do banco. */
export function glyphFor(kind: GlyphKind | VenueKind | null | undefined): GlyphKind | 'ponto' {
  if (!kind) return 'ponto';
  if (kind in GLYPH_SHAPES) return kind as GlyphKind;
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
      {g === 'ponto' ? (
        <MapPin size={size} color={color} strokeWidth={strokeWidth} />
      ) : (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          {GLYPH_SHAPES[g]}
        </Svg>
      )}
    </View>
  );
}
