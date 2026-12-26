import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { categoryText, type CategoryId } from '@/features/categories/catalog';
import { formatDistance } from '@/lib/geo';
import { colors, radius, spacing } from '@/theme';
import type { BaseHit } from './baseData';

/** data-focusring: anel de foco do teclado na web (R0). */
const focusRing = { dataSet: { focusring: '1' } } as object;

/**
 * Resultado da busca que vem da base aberta (Overture), não dos lugares do FOMO: contorno tracejado, sem ícone de
 * categoria confirmada e "segundo a base" no texto — nunca parece lugar confirmado pela galera.
 */
export function BaseResultRow({ hit, selected, onPress }: { hit: BaseHit; selected?: boolean; onPress: () => void }) {
  const cat = categoryText(hit.kind as CategoryId, 'imported');
  const dist = formatDistance(hit.distanceM);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${hit.name}. ${cat}, ainda não confirmado pela galera${dist ? `, a ${dist}` : ''}`}
      accessibilityState={{ selected: !!selected }}
      {...focusRing}
      style={({ pressed }) => [styles.row, selected && styles.sel, pressed && styles.pressed]}
    >
      <View style={styles.tile} />
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={1}>{hit.name}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>{cat}</Text>
      </View>
      {dist ? <Text variant="caption" tone="muted" style={styles.dist}>{dist}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radius.control },
  sel: { backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.85 },
  tile: { width: 36, height: 36, borderRadius: radius.chip, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderSubtle },
  text: { flex: 1, minWidth: 0, gap: 2 },
  dist: { fontVariant: ['tabular-nums'] },
});
