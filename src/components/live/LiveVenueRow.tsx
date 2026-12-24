import { Pressable, StyleSheet, View } from 'react-native';
import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { Text } from '@/components/ui';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import { ageLabel } from '@/features/live/freshness';
import { liveA11y, liveTitle } from '@/features/live/liveText';
import { VENUE_KIND } from '@/features/venues/labels';
import { formatDistance } from '@/lib/geo';
import { colors, heatScale, radius, spacing } from '@/theme';

/** data-focusring: anel de foco do teclado na web (R0). */
const focusRing = { dataSet: { focusring: '1' } } as object;

type Props = { item: LiveVenueItem; selected?: boolean; onPress: () => void };

/**
 * Linha da lista do mapa (R1.1): duas linhas e a distância à direita, sem seta.
 * Com relato: a 2ª linha é o estado (cor da lotação) e a idade. Sem relato: categoria e bairro, em tom neutro —
 * nada sugere movimento que ninguém contou.
 */
export function LiveVenueRow({ item: { v, view }, selected, onPress }: Props) {
  const live = view.freshness !== 'none';
  const h = live && view.crowd ? heatScale[view.crowd] : null;
  const meta = [VENUE_KIND[v.kind], v.neighborhood].filter(Boolean).join(' · ');
  const dist = formatDistance(v.distanceM);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${liveA11y(v.name, view)}${dist ? `, a ${dist}` : ''}`}
      accessibilityState={{ selected: !!selected }}
      {...focusRing}
      style={({ pressed }) => [styles.row, selected && styles.sel, pressed && styles.pressed]}
    >
      <View style={[styles.tile, { backgroundColor: h ? h.bg : colors.surfaceRaised, borderColor: h ? h.bg : live ? colors.text : colors.borderSubtle, opacity: view.freshness === 'aging' ? 0.7 : 1 }]}>
        <CategoryGlyph kind={v.kind} size={18} color={h ? h.fg : live ? colors.text : colors.textSecondary} decorative />
      </View>
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={1}>{v.name}</Text>
        {live ? (
          <Text variant="caption" numberOfLines={1}>
            <Text variant="caption" style={{ color: h ? h.ink : colors.text, fontWeight: '800' }}>{liveTitle(view)}</Text>
            <Text variant="caption" tone="muted">{` · ${ageLabel(view.ageMin)}`}</Text>
          </Text>
        ) : (
          <Text variant="caption" tone="secondary" numberOfLines={1}>{meta || 'Sem relato agora'}</Text>
        )}
      </View>
      {dist ? <Text variant="caption" tone="muted" style={styles.dist}>{dist}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radius.control },
  sel: { backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.85 },
  tile: { width: 36, height: 36, borderRadius: radius.chip, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 2 },
  dist: { fontVariant: ['tabular-nums'] },
});
