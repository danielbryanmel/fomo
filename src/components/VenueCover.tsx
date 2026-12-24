/**
 * Capa ilustrada do lugar (FOMO 2.0): usada enquanto não há foto da galera.
 * - Determinística: a mesma semente (id do lugar) gera sempre a mesma capa.
 * - Escura e dessaturada: cor saturada fica reservada ao movimento (termômetro) e à ação (magenta).
 * - Sem foto de terceiros: padrão de glifos + disco + glifo grande da categoria.
 */
import { useId, useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, Path, Rect, Use } from 'react-native-svg';
import { GLYPH_LABEL, GLYPH_SHAPES, glyphFor, type GlyphKind } from '@/components/icons/CategoryGlyph';
import type { VenueKind } from '@/types/domain';

/** Tons de fundo por categoria [base, disco] — escuros e dessaturados (ilustração, não muda com o tema). */
const TINT: Record<GlyphKind | 'ponto', readonly [string, string]> = {
  bar: ['#2E1B33', '#3F2747'],
  balada: ['#1E1A38', '#2B2550'],
  samba: ['#33201A', '#4A2E24'],
  casa_de_show: ['#1A2433', '#26344A'],
  musica_ao_vivo: ['#251F36', '#352C4D'],
  rooftop: ['#172A33', '#213C49'],
  pub: ['#2F2618', '#453722'],
  boteco: ['#331A27', '#4A2638'],
  restaurante: ['#2A2418', '#3C3322'],
  ponto: ['#1E1D22', '#2C2A32'],
};
const INK = '#F4F1F6';

/** Marcador (Lucide map-pin) para `ponto`, que não tem glifo próprio. */
const PIN_SHAPE = [
  <Path key="a" d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />,
  <Circle key="b" cx={12} cy={10} r={3} />,
];

/** FNV-1a 32 bits → semente estável. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
/** mulberry32: gerador pseudoaleatório pequeno e determinístico. */
function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function mix(a: string, b: string, t: number) {
  const p = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  const c = [1, 3, 5].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

type Props = {
  kind: GlyphKind | VenueKind | null | undefined;
  /** Semente estável (use o id do lugar). Sem id, usa o nome. */
  seed?: string | null;
  name?: string | null;
  /** Largura de referência do desenho (o SVG preenche o contêiner cortando as sobras). */
  width?: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
};

export function VenueCover({ kind, seed, name, width = 390, height = 200, style }: Props) {
  const g = glyphFor(kind);
  const rid = `cv${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const art = useMemo(() => {
    const r = rng(hash(`${g}:${seed || name || 'fomo'}`));
    const [b1, b2] = TINT[g];
    const w = width;
    const h = height;
    const step = 34;
    const off = r() * step;
    const tiles: { x: number; y: number }[] = [];
    for (let y = -6 - off / 2, row = 0; y < h + 20; y += step, row++) {
      for (let x = ((row % 2) * step) / 2 - 6 - off; x < w + 20; x += step) tiles.push({ x, y });
    }
    const cx = w * (0.62 + r() * 0.14);
    const cy = h * (0.46 + r() * 0.12);
    const sparks = Array.from({ length: 3 }, () => ({
      x: w * (0.08 + r() * 0.36),
      y: h * (0.25 + r() * 0.6),
      s: 2.5 + r() * 2.5,
      o: 0.25 + r() * 0.35,
    }));
    // variação sutil do tom (±4 % rumo ao claro/escuro), mantendo o escuro dessaturado
    const shade = (r() - 0.5) * 0.08;
    const base = shade >= 0 ? mix(b1, INK, shade / 2) : mix(b1, '#000000', -shade);
    return { tiles, cx, cy, sparks, base, disc: b2, inner: mix(b2, INK, 0.06), S: h * 0.026 };
  }, [g, seed, name, width, height]);

  const shape = g === 'ponto' ? PIN_SHAPE : GLYPH_SHAPES[g];
  const { S } = art;

  return (
    <View
      style={[{ height, overflow: 'hidden', backgroundColor: art.base }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Capa ilustrada: ${GLYPH_LABEL[g]}`}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice">
        <Defs>
          <G id={rid} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            {shape}
          </G>
        </Defs>
        <Rect width={width} height={height} fill={art.base} />
        <G opacity={0.1}>
          {art.tiles.map((t) => (
            <Use key={`${t.x}:${t.y}`} href={`#${rid}`} transform={`translate(${t.x} ${t.y}) scale(0.55)`} />
          ))}
        </G>
        <Circle cx={art.cx} cy={art.cy} r={height * 0.62} fill={art.disc} />
        <Circle cx={art.cx} cy={art.cy} r={height * 0.42} fill={art.inner} />
        <G transform={`translate(${art.cx - 12 * S} ${art.cy - 12 * S}) scale(${S})`} fill="none" stroke={INK} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          {shape}
        </G>
        {art.sparks.map((p, i) => (
          <Path key={i} d={`M${p.x} ${p.y - p.s}v${2 * p.s}M${p.x - p.s} ${p.y}h${2 * p.s}`} stroke={INK} strokeWidth={1.6} strokeLinecap="round" opacity={p.o} />
        ))}
      </Svg>
    </View>
  );
}
