import { Lock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { colors, radius, spacing } from '@/theme';
import { placesFrom, project } from './personalPlaces';

type PostLike = Parameters<typeof placesFrom>[0][number];

/**
 * R6 · "Meu mapa": os lugares por onde você passou (pelas suas publicações), como pontos numa caixa — sem tiles,
 * sem rede e sem localização. SÓ no seu próprio perfil: o conjunto dos lugares de uma pessoa revela rotina
 * (onde mora, onde sai), mesmo que cada post seja público. Por isso não aparece para quem visita.
 */
export function PersonalMap({ posts }: { posts: PostLike[] }) {
  const places = placesFrom(posts);
  const [w, setW] = useState(0);
  if (!places.length) return null;
  const pts = project(places);
  const H = 140;
  const label = `${places.length} ${places.length === 1 ? 'lugar' : 'lugares'}`;
  return (
    <View style={styles.card} accessible accessibilityLabel={`Meu mapa: ${label}. ${places.slice(0, 5).map((p) => p.name).join(', ')}. Só você vê.`}>
      <View style={styles.head}>
        <Text variant="section" style={styles.flex}>Meu mapa</Text>
        <Text variant="caption" tone="secondary">{label}</Text>
      </View>
      <View style={[styles.box, { height: H }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w ? pts.map((p, i) => {
          const s = 8 + Math.min(places[i]!.visits - 1, 3) * 3;
          return <View key={places[i]!.key} style={[styles.dot, { width: s, height: s, left: p.x * w - s / 2, top: p.y * H - s / 2, opacity: i < 5 ? 1 : 0.6 }]} />;
        }) : null}
        <View style={styles.private}>
          <Lock size={12} color={colors.textSecondary} />
          <Text variant="small" tone="secondary">Só você vê</Text>
        </View>
      </View>
      <Text variant="caption" tone="secondary" numberOfLines={2}>{places.slice(0, 3).map((p) => p.name).join(' · ')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  flex: { flex: 1 },
  box: { borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' },
  dot: { position: 'absolute', borderRadius: radius.pill, backgroundColor: colors.text, borderWidth: 2, borderColor: colors.surface },
  private: { position: 'absolute', left: spacing.sm, bottom: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.xxs,
    paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised },
});
