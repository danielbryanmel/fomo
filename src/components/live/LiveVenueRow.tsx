import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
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
  const dot = view.crowd ? heatScale[view.crowd].dot : live ? colors.text : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={liveA11y(v.name, view)}
      style={({ pressed }) => [styles.row, selected && styles.sel, pressed && { opacity: 0.85 }]}
    >
      <View style={[styles.state, { borderColor: live ? dot : colors.border, opacity: view.freshness === 'aging' ? 0.7 : 1 }]}>
        <View style={[styles.dot, { backgroundColor: dot, borderColor: live ? 'transparent' : colors.textMuted }]} />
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
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radius.md },
  sel: { backgroundColor: colors.surface },
  state: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  flex: { flex: 1, gap: 1 },
});
