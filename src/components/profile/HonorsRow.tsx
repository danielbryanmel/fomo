import { router } from 'expo-router';
import { Compass, Crown, Flame, Megaphone } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Text } from '@/components/ui/Text';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import type { Honor } from '@/repositories';
import { colors, radius, spacing } from '@/theme';

const ICON = { hall_of_fame: Crown, ambassador: Megaphone, night_top: Flame, explorer: Compass } as const;

/** Selos conquistados (Hall da Fama, Embaixador, Rolê nº1 da noite). Some se não houver nenhum. */
export function HonorsRow({ userId }: { userId: string }) {
  const list = useAsync(() => repositories.growth.honors(userId).catch(() => [] as Honor[]), [userId]);
  const items = list.data ?? [];
  if (!items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {items.map((h, i) => {
        const Icon = ICON[h.kind];
        const gold = h.kind === 'hall_of_fame';
        return (
          <PressableScale key={`${h.kind}-${h.year ?? i}`} scaleTo={0.96} accessibilityRole="link" accessibilityLabel={h.label}
            onPress={() => router.push(h.kind === 'hall_of_fame' ? { pathname: '/hall', params: h.year ? { ano: String(h.year) } : {} } : '/reputation')}
            style={[styles.chip, gold && styles.gold]}>
            <Icon size={14} color={gold ? colors.textOnAccent : colors.accentPink} />
            <Text style={[styles.text, gold && { color: colors.textOnAccent }]}>{h.label}</Text>
          </PressableScale>
        );
      })}
      <View style={{ width: 1 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  gold: { backgroundColor: colors.accentPink, borderColor: colors.accentPink },
  text: { fontSize: 13, fontWeight: '700', color: colors.text },
});
