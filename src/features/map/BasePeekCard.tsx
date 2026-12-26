import { Navigation, X } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';
import { Button, Text } from '@/components/ui';
import { IconButton } from '@/components/ui/IconButton';
import { directionsUrl } from '@/features/venues/VenuePeekCard';
import { colors, radius, spacing } from '@/theme';
import type { BasePlace } from './baseLayer';
import { importedCategoryLabel } from './categoryOrigin';

/**
 * E1 · Cartão de um ponto da base: deixa claro que é um lugar da base aberta, ainda NÃO confirmado pela galera,
 * e que a categoria é a da fonte (não da comunidade). Sem lotação, sem amigos, sem "ao vivo".
 */
export function BasePeekCard({ place, bottom, onClose, onHeight }: { place: BasePlace; bottom: number; onClose: () => void; onHeight?: (h: number) => void }) {
  return (
    <View onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)} style={[styles.card, { bottom }]} accessibilityRole="summary" accessibilityLabel={`${place.name}, lugar da base, ainda não confirmado`}>
      <View style={styles.row}>
        <View style={styles.dot} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>{place.name}</Text>
          <View style={styles.meta}>
            <View style={styles.importedTag}>
              <Text variant="caption" tone="secondary">{importedCategoryLabel(place.kind)}</Text>
            </View>
            <Text variant="caption" tone="muted">Ainda não confirmado pela galera</Text>
          </View>
        </View>
        <IconButton label="Fechar" icon={<X size={18} color={colors.textSecondary} />} onPress={onClose} />
      </View>
      <View style={styles.actions}>
        <Button
          label="Como chegar"
          variant="secondary"
          icon={<Navigation size={16} color={colors.text} />}
          onPress={() => void Linking.openURL(directionsUrl({ name: place.name, latitude: place.lat, longitude: place.lon }))}
        />
      </View>
      <Text variant="small" tone="muted">Fonte: Overture Maps · CDLA-Permissive-2.0</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute', left: spacing.lg, right: spacing.lg, gap: spacing.sm, padding: spacing.md,
    borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0, gap: 4 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pin.base },
  // categoria da FONTE: contorno tracejado (a confirmada pela galera é cheia — ver CategoryBadge)
  importedTag: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, borderRadius: radius.badge, paddingHorizontal: 6, paddingVertical: 1 },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
