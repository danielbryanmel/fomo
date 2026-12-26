import { StyleSheet, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { Text } from '@/components/ui';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import { ageLabel } from '@/features/live/freshness';
import { liveA11y, liveTitle } from '@/features/live/liveText';
import { colors, controlHeight, heatScale, radius, spacing } from '@/theme';

/**
 * R1 · Cartão do carrossel "Acontecendo agora" na folha do mapa. Só aparece para lugar com relato válido:
 * forma = categoria (ícone), cor = lotação, e a idade do relato sempre visível. Nada simulado entra aqui.
 */
export function LiveNowCard({ item: { v, view }, selected, onPress }: { item: LiveVenueItem; selected?: boolean; onPress: () => void }) {
  const h = view.crowd ? heatScale[view.crowd] : null;
  const aging = view.freshness === 'aging';
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.97}
      accessibilityRole="button"
      accessibilityLabel={liveA11y(v.name, view)}
      accessibilityState={{ selected: !!selected }}
      dataSet={{ focusring: '1' }}
      style={[styles.card, view.crowd === 4 && !aging && styles.hot, selected && styles.sel]}
    >
      <View style={[styles.tile, { backgroundColor: h ? h.bg : colors.surfaceHigh, opacity: aging ? 0.7 : 1 }]}>
        <CategoryGlyph kind={v.kind} size={20} color={h ? h.fg : colors.text} decorative />
      </View>
      <View style={styles.text}>
        {/* R1.1: nome em até duas linhas (antes cortava "Bar do …" em nomes comuns de SP) */}
        <Text variant="bodyStrong" numberOfLines={2}>{v.name}</Text>
        <Text variant="caption" numberOfLines={1}>
          <Text variant="caption" style={{ color: h ? h.ink : colors.text, fontWeight: '800' }}>{liveTitle(view)}</Text>
          <Text variant="caption" tone="muted">{` · ${ageLabel(view.ageMin)}`}</Text>
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 248,
    minHeight: controlHeight.lg + spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm + spacing.xxs,
    borderRadius: radius.button,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  hot: { borderColor: colors.liveBorder },
  sel: { borderColor: colors.text },
  tile: { width: 40, height: 40, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: spacing.xxs },
});
