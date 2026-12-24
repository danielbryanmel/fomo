import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Text } from '@/components/ui';
import { LEVELS } from '@/config/levels';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import type { Honor } from '@/repositories';
import { colors, radius, spacing } from '@/theme';
import type { UserProfile } from '@/types/domain';

/**
 * R6 · Gamificação discreta: nível, credibilidade e selos numa linha só, no fim do perfil, que abre /reputation.
 * Antes: cartão grande de nível + XP + barra no topo e selos em destaque (para quem tem 0, era um placar de zeros).
 * Credibilidade continua visível porque ajuda a confiar nos relatos da pessoa — mas como texto, não como placar.
 */
export function ReputationSummary({ profile }: { profile: UserProfile }) {
  const honors = useAsync(() => repositories.growth.honors(profile.id).catch(() => [] as Honor[]), [profile.id]);
  const level = LEVELS.find((l) => l.level === profile.level) ?? LEVELS[0]!;
  const n = honors.data?.length ?? 0;
  const parts = [`Nível ${level.level} · ${level.name}`, `credibilidade ${Math.round(profile.credibilityScore)}`, n ? `${n} ${n === 1 ? 'selo' : 'selos'}` : null].filter(Boolean);
  return (
    <PressableScale onPress={() => router.push('/reputation')} scaleTo={0.98} style={styles.row} dataSet={{ focusring: '1' }}
      accessibilityRole="link" accessibilityLabel={`${parts.join(', ')}. Ver reputação`}>
      <View style={styles.flex}>
        <Text variant="label" tone="secondary">Reputação</Text>
        <Text variant="caption" tone="secondary" numberOfLines={2}>{parts.join(' · ')}</Text>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderRadius: radius.card, borderWidth: 1, borderColor: colors.borderSubtle },
  flex: { flex: 1, gap: 2 },
});
