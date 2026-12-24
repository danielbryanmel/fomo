import { router } from 'expo-router';
import { MapPinCheck } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, LiveDot, Skeleton, Text } from '@/components/ui';
import { hasReportedHere, quietCopy } from '@/features/firstRun/firstRun';
import { LiveNowCard } from '@/features/explore/LiveNowCard';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import { colors, controlHeight, radius, spacing } from '@/theme';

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
  return <QuietBlock />;
}

/**
 * Mapa sem relato na área (o caso mais comum hoje em produção). Diz a verdade, explica em uma frase como o mapa
 * acende e oferece a ação. Para quem nunca mandou relato neste aparelho, mostra os 3 passos uma vez.
 */
function QuietBlock() {
  const [firstTime] = useState(() => !hasReportedHere());
  const copy = quietCopy({ hour: new Date().getHours(), firstTime });
  return (
    <View style={styles.quiet} accessibilityRole="summary">
      {/* título e ação na mesma linha: com a folha recolhida (224 px) é isso que aparece */}
      <View style={styles.quietHead}>
        <Text variant="bodyStrong" style={styles.flex}>{copy.title}</Text>
        <Button label={copy.cta} size="md" icon={<MapPinCheck size={16} color={colors.textOnAccent} />} onPress={() => router.push('/aqui')} />
      </View>
      <Text variant="caption" tone="secondary">{copy.body}</Text>
      {copy.steps ? (
        <View style={styles.steps} accessibilityRole="list" accessibilityLabel="Como mandar o primeiro relato">
          {copy.steps.map((t, i) => (
            <View key={t} style={styles.step} accessibilityRole="listitem">
              <View style={styles.n}><Text variant="small" style={styles.nText}>{i + 1}</Text></View>
              <Text variant="caption" tone="secondary" style={styles.flex}>{t}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  cards: { flexDirection: 'row', gap: spacing.sm },
  quiet: { gap: spacing.sm },
  quietHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch' },
  steps: { gap: spacing.xs, alignSelf: 'stretch' },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  n: { width: 20, height: 20, borderRadius: radius.pill, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  nText: { fontWeight: '800' },
});
