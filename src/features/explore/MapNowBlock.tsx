import { ScrollView, StyleSheet, View } from 'react-native';
import { LiveDot, Skeleton, Text } from '@/components/ui';
import { LiveNowCard } from '@/features/explore/LiveNowCard';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import { controlHeight, radius, spacing } from '@/theme';

/**
 * Prioridade 1 da folha: o que está acontecendo agora. Só relato real, com idade sempre visível.
 * Carregando = esqueleto; sem relato = convite curto (sem fingir atividade).
 */
export function MapNowBlock({ cards, selectedId, onSelect, clock, loading }: { cards: LiveVenueItem[]; selectedId: string | null; onSelect: (id: string) => void; clock: string; loading: boolean }) {
  if (cards.length > 0) {
    return (
      <View style={styles.block}>
        <View style={styles.head}>
          <LiveDot />
          <Text variant="headline" style={styles.flex}>Acontecendo agora</Text>
          <Text variant="caption" tone="muted">{clock}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
          {cards.map((it) => (
            <LiveNowCard key={it.v.id} item={it} selected={it.v.id === selectedId} onPress={() => onSelect(it.v.id)} />
          ))}
        </ScrollView>
      </View>
    );
  }
  if (loading) {
    return (
      <View style={styles.cards} accessibilityLabel="Carregando lugares" aria-busy>
        <Skeleton width={248} height={controlHeight.lg + spacing.md} rounded={radius.button} />
        <Skeleton width={120} height={controlHeight.lg + spacing.md} rounded={radius.button} />
      </View>
    );
  }
  return (
    <View style={styles.quiet}>
      <Text variant="label" tone="secondary">Ninguém contou como está nesta área ainda · {clock}</Text>
      <Text variant="caption" tone="muted">Chegou num lugar? Toque nele e conte como está.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  cards: { flexDirection: 'row', gap: spacing.sm },
  quiet: { gap: spacing.xxs, paddingVertical: spacing.xs },
});
