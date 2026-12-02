import { router } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import type { NightRankItem } from '@/repositories';
import { colors, heatScale, radius, spacing } from '@/theme';

const MEDAL = ['1º', '2º', '3º'];
const clampHeat = (n: number | null) => (n ? (Math.min(4, Math.max(1, Math.round(n))) as 1 | 2 | 3 | 4) : null);

/** "Ontem à noite · Top 3": os rolês que mais movimentaram a noite passada. Some se não teve movimento. */
export function NightRanking() {
  const list = useAsync(() => repositories.growth.nightRanking().catch(() => [] as NightRankItem[]), []);
  const items = list.data ?? [];
  if (!items.length) return null;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Trophy size={16} color={colors.accentPink} />
        <Text variant="bodyStrong">Ontem à noite</Text>
        <Text tone="secondary" variant="caption">· top {items.length}</Text>
      </View>
      {items.map((it, i) => {
        const h = clampHeat(it.peak);
        return (
          <Pressable
            key={it.id}
            accessibilityRole="button"
            accessibilityLabel={`${MEDAL[i]} lugar: ${it.title}`}
            onPress={() => router.push({ pathname: '/event/[id]', params: { id: it.id } })}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
          >
            <Text style={[styles.pos, i === 0 && { color: colors.accentPink }]}>{MEDAL[i]}</Text>
            <View style={styles.flex}>
              <Text numberOfLines={1} variant="bodyStrong">{it.title}</Text>
              <Text numberOfLines={1} tone="secondary" variant="caption">
                {[it.venueName, it.people ? `${it.people} check-ins` : null].filter(Boolean).join(' · ') || 'Movimentou a noite'}
              </Text>
            </View>
            {h ? (
              <View style={[styles.heat, { backgroundColor: heatScale[h].bg }]}>
                <Text style={[styles.heatText, { color: heatScale[h].fg }]}>{heatScale[h].label}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, gap: 4, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
  pos: { width: 28, fontSize: 15, fontWeight: '800', color: colors.textSecondary },
  flex: { flex: 1, minWidth: 0 },
  heat: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  heatText: { fontSize: 11, fontWeight: '700' },
});
