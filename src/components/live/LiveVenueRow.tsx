import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { Text } from '@/components/ui';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import { liveA11y, liveDetail, liveTitle } from '@/features/live/liveText';
import { VENUE_KIND } from '@/features/venues/labels';
import { formatDistance } from '@/lib/geo';
import { colors, heatScale, radius, spacing } from '@/theme';

type Props = { item: LiveVenueItem; selected?: boolean; onPress: () => void };

/** Linha da folha "Agora": estado ao vivo em destaque, idade sempre visível, sem relato identificado com clareza. */
export function LiveVenueRow({ item: { v, view }, selected, onPress }: Props) {
  const live = view.freshness !== 'none';
  // tile: forma = categoria (glifo), cor = movimento (estado ao vivo). Sem relato: grafite.
  const h = view.crowd ? heatScale[view.crowd] : null;
  const tileBg = h && live ? h.bg : colors.surfaceRaised;
  const tileBorder = h && live ? h.bg : live ? colors.text : colors.border;
  const ink = h && live ? h.fg : live ? colors.text : colors.textSecondary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={liveA11y(v.name, view)}
      style={({ pressed }) => [styles.row, selected && styles.sel, pressed && { opacity: 0.85 }]}
    >
      <View style={[styles.state, { backgroundColor: tileBg, borderColor: tileBorder, opacity: view.freshness === 'aging' ? 0.7 : 1 }]}>
        <CategoryGlyph kind={v.kind} size={20} color={ink} decorative />
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>{v.name}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {[VENUE_KIND[v.kind], v.neighborhood, formatDistance(v.distanceM)].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="caption" numberOfLines={1} style={{ color: live ? colors.text : colors.textMuted, fontWeight: live ? '700' : '400' }}>
          {liveTitle(view)}<Text variant="caption" tone="muted">{`  ${liveDetail(view)}`}</Text>
        </Text>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radius.control },
  sel: { backgroundColor: colors.surfaceRaised },
  state: { width: 40, height: 40, borderRadius: radius.chip, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 1 },
});
