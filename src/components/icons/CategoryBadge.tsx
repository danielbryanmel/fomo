/**
 * E2 · Etiqueta de categoria com a ORIGEM visível:
 *  - confirmada (curadoria/galera): ícone + nome, fundo cheio;
 *  - importada (fonte aberta): sem ícone, contorno tracejado e "segundo a base". Nunca parece confirmada.
 */
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { CATEGORY, categoryText, type CategoryId, type CategoryOrigin } from '@/features/categories/catalog';
import { colors, radius, spacing } from '@/theme';
import { CategoryGlyph } from './CategoryGlyph';

export function CategoryBadge({ id, origin }: { id: CategoryId | null; origin: CategoryOrigin }) {
  const text = categoryText(id, origin);
  if (origin === 'imported') {
    return (
      <View style={[styles.badge, styles.imported]} accessible accessibilityLabel={`Categoria segundo a base aberta: ${text.replace(' · segundo a base', '')}. Ainda não confirmada.`}>
        <Text variant="caption" tone="secondary">{text}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.badge, styles.confirmed]} accessible accessibilityLabel={`Categoria: ${text}`}>
      {id ? <CategoryGlyph kind={CATEGORY[id].glyph === 'ponto' ? null : CATEGORY[id].glyph} size={14} decorative color={colors.text} strokeWidth={2.2} /> : null}
      <Text variant="caption" style={{ fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.badge },
  confirmed: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  imported: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong },
});
