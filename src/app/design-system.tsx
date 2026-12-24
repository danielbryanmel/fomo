import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { BadgeCheck, Flame, Users } from 'lucide-react-native';
import { FomoMark } from '@/components/brand/FomoMark';
import { CategoryGlyph, GLYPH_KINDS, GLYPH_LABEL } from '@/components/icons/CategoryGlyph';
import { CategoryBadge } from '@/components/icons/CategoryBadge';
import { CATEGORY } from '@/features/categories/catalog';
import { VenueCover } from '@/components/VenueCover';
import { VenuePin } from '@/components/map/VenuePin';
import { pinSpec } from '@/features/map/pinSpec';
import { Button, Card, Chip, Screen, Skeleton, Text } from '@/components/ui';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { levelProgress } from '@/config/levels';
import { colors, radius, spacing, typography, type TypographyVariant } from '@/theme';

const SWATCHES = [
  ['background', colors.background],
  ['surface', colors.surface],
  ['surfaceRaised', colors.surfaceRaised],
  ['surfaceSheet', colors.surfaceSheet],
  ['border', colors.border],
  ['accentPink', colors.accentPink],
  ['accent', colors.accent],
  ['accentPurple', colors.accentPurple],
  ['textMuted', colors.textMuted],
  ['magentaInk', colors.magentaInk],
  ['violetInk', colors.violetInk],
  ['pin.base', colors.pin.base],
  ['pin.known', colors.pin.known],
] as const;

/** Vitrine de tokens e componentes — só em desenvolvimento. */
export default function DesignSystemScreen() {
  if (!__DEV__) return <Redirect href="/" />;
  const demo = levelProgress(420);

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <View style={styles.center}>
        <View style={styles.marks}>
          <FomoMark size={72} variant="glass" />
          <FomoMark size={72} />
          <FomoMark size={72} variant="white" />
        </View>
        <Text variant="caption" tone="muted">Símbolo oficial · Identidade V4 — "O olhar que escapa"</Text>
      </View>

      <Section title="Cores">
        <View style={styles.swatches}>
          {SWATCHES.map(([name, hex]) => (
            <View key={name} style={styles.swatch}>
              <View style={[styles.swatchColor, { backgroundColor: hex }]} />
              <Text variant="caption">{name}</Text>
              <Text variant="caption" tone="muted">{hex}</Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Tipografia">
        {(Object.keys(typography) as TypographyVariant[]).map((v) => (
          <Text key={v} variant={v}>{v} — Rolê bom é rolê compartilhado</Text>
        ))}
      </Section>

      <Section title="Família de ícones (E2)">
        <Text variant="caption" tone="muted">A forma identifica o lugar; a cor é sempre a do movimento. Grade 24, traço 2, pontas arredondadas.</Text>
        <View style={styles.glyphs}>
          {GLYPH_KINDS.map((k) => (
            <View key={k} style={styles.glyph}>
              <View style={styles.glyphTile}><CategoryGlyph kind={k} size={28} decorative /></View>
              <Text variant="caption" tone="secondary" align="center" numberOfLines={2}>{GLYPH_LABEL[k]}</Text>
              {CATEGORY[k].status === 'futura' ? <Text variant="micro" tone="muted" align="center">futura</Text> : null}
            </View>
          ))}
        </View>
        <View style={styles.sizes}>
          {[16, 20, 24, 32].map((n) => (
            <View key={n} style={styles.sizeRow}>
              {GLYPH_KINDS.map((k) => <CategoryGlyph key={k} kind={k} size={n} decorative color={colors.textSecondary} />)}
              <Text variant="micro" tone="muted">{n}px</Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Categoria confirmada × importada">
        <View style={styles.badges}>
          <CategoryBadge id="bar" origin="confirmed" />
          <CategoryBadge id="bar" origin="imported" />
          <CategoryBadge id="musica_ao_vivo" origin="confirmed" />
          <CategoryBadge id="musica_ao_vivo" origin="imported" />
        </View>
        <Text variant="caption" tone="muted">Importada: sem ícone, tracejada, sempre “segundo a base”. "Casa com palco" só vira "Música ao vivo" com confirmação.</Text>
      </Section>

      <Section title="Lugares no mapa: 3 níveis">
        <View style={styles.pins}>
          {([
            ['Ao vivo · Lotado', pinSpec({ origin: 'curated', freshness: 'fresh', crowd: 4 }), 'casa_de_show', 'Lotado', 'há 5 min'],
            ['Ao vivo · Cheio', pinSpec({ origin: 'curated', freshness: 'fresh', crowd: 3 }), 'bar', 'Cheio', 'há 8 min'],
            ['Ao vivo · Tranquilo', pinSpec({ origin: 'imported', freshness: 'fresh', crowd: 2 }), 'samba', 'Tranquilo', 'há 12 min'],
            ['Esfriando', pinSpec({ origin: 'curated', freshness: 'aging', crowd: 3 }), 'bar', 'Cheio', 'há 40 min'],
            ['Conhecido · sem relato', pinSpec({ origin: 'curated', freshness: 'none', crowd: null }), 'balada', undefined, undefined],
            ['Ponto de base', pinSpec({ origin: 'imported', freshness: 'none', crowd: null }), 'bar', undefined, undefined],
          ] as const).map(([t, s, k, c, a]) => (
            <View key={t} style={styles.pin}>
              <View style={styles.pinStage}><VenuePin spec={s} kind={k} name={t} crowdLabel={c} age={a} /></View>
              <Text variant="caption" tone="secondary" align="center" numberOfLines={2}>{t}</Text>
            </View>
          ))}
        </View>
        <Text variant="caption" tone="muted">Ao vivo nunca entra em grupo. Base: sem nome até o zoom 16, vira conhecido no 1º relato ou check-in.</Text>
      </Section>

      <Section title="Capas ilustradas">
        {([['samba', 'demo-samba-1', 'Ó do Borogodó'], ['balada', 'demo-balada-2', 'D-Edge'], ['bar', 'demo-bar-3', 'Caixote Bar']] as const).map(([k, id, n]) => (
          <View key={id} style={styles.coverDemo}>
            <VenueCover kind={k} seed={id} name={n} height={150} style={{ borderRadius: radius.lg }} />
            <Text variant="caption" tone="muted">{n} · {GLYPH_LABEL[k]}</Text>
          </View>
        ))}
      </Section>

      <Section title="Ações">
        <Button label="Publicar rolê" />
        <Button label="Seguir" variant="secondary" />
        <Button label="Cancelar" variant="ghost" />
        <Button label="Denunciar" variant="danger" />
        <Button label="Carregando" loading />
        <View style={styles.chips}>
          {['Tudo', 'Festas', 'Bares', 'Shows', 'Geek'].map((c, i) => (
            <Chip key={c} label={c} selected={i === 0} />
          ))}
        </View>
      </Section>

      <Section title="Sinais separados (decisão V2)">
        <Card>
          <View style={styles.signals}>
            <Signal icon={<Users size={18} color={colors.signal.popularity} />} label="Popularidade" value="1,2 mil seguidores" />
            <Signal icon={<Flame size={18} color={colors.signal.experience} />} label="Experiência" value={`Nv ${demo.current.level} · ${demo.current.name}`} />
            <Signal icon={<BadgeCheck size={18} color={colors.signal.credibility} />} label="Credibilidade" value="72/100" />
          </View>
          <View style={styles.progress}>
            <Text variant="caption" tone="secondary">
              420 XP · próximo: {demo.next?.name}
            </Text>
            <ProgressBar value={demo.progress} accessibilityLabel="Progresso para o próximo nível" />
          </View>
        </Card>
      </Section>

      <Section title="Carregamento">
        <Card>
          <View style={styles.skeletonRow}>
            <Skeleton width={44} height={44} rounded={radius.pill} />
            <View style={styles.skeletonLines}>
              <Skeleton width="60%" />
              <Skeleton width="35%" height={12} />
            </View>
          </View>
          <View style={styles.progress}>
            <Skeleton height={180} rounded={radius.md} />
          </View>
        </Card>
      </Section>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" tone="muted">{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

function Signal({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <View style={styles.signal}>
      {icon}
      <Text variant="caption" tone="muted">{label}</Text>
      <Text variant="caption">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sizes: { gap: spacing.sm, marginTop: spacing.md },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  content: { paddingVertical: spacing.xl, gap: spacing.xxl },
  center: { alignItems: 'center', gap: spacing.sm },
  marks: { flexDirection: 'row', gap: spacing.xl },
  section: { gap: spacing.md },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  swatch: { width: 96, gap: spacing.xxs },
  swatchColor: { height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  signals: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  signal: { flex: 1, gap: spacing.xxs },
  progress: { marginTop: spacing.lg, gap: spacing.xs },
  glyphs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  glyph: { width: 80, alignItems: 'center', gap: spacing.xs },
  pins: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  pin: { width: 96, alignItems: 'center', gap: spacing.xs },
  pinStage: { width: 64, height: 56, borderRadius: radius.md, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  glyphTile: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  coverDemo: { gap: spacing.xs },
  skeletonRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  skeletonLines: { flex: 1, gap: spacing.sm },
});
