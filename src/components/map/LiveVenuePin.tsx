import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import { ageLabel } from '@/features/live/freshness';
import { liveTitle } from '@/features/live/liveText';
import { colors, heatScale, spacing } from '@/theme';

/** Pin de lugar (nativo). Mesmas regras do pin Web: ao vivo cheio e colorido, envelhecendo apagado, sem relato vazado. */
export function LiveVenuePin({ item: { v, view }, selected }: { item: LiveVenueItem; selected?: boolean }) {
  const live = view.freshness !== 'none';
  const color = view.crowd ? heatScale[view.crowd].dot : live ? colors.text : colors.textMuted;
  const size = selected ? 18 : live ? 14 : 9;
  return (
    <View style={[styles.wrap, view.freshness === 'aging' && { opacity: 0.62 }]} pointerEvents="none">
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: live ? color : colors.background,
        borderColor: selected ? colors.text : color, borderWidth: live ? (selected ? 2.5 : 0) : 2 }} />
      {live || selected ? (
        <View style={[styles.label, selected && styles.sel]}>
          <Text variant="label" numberOfLines={1} style={{ fontSize: 13, fontWeight: '700' }}>
            {v.name}
            {live ? <Text style={{ fontSize: 13, fontWeight: '800', color: view.crowd ? heatScale[view.crowd].dot : colors.text }}>{`  ${liveTitle(view)}`}</Text> : null}
            {live ? <Text style={{ fontSize: 12, color: colors.textMuted }}>{`  ${ageLabel(view.ageMin)}`}</Text> : null}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  label: { maxWidth: 240, paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(21,20,23,0.92)' },
  sel: { borderWidth: 1, borderColor: colors.borderStrong },
});
