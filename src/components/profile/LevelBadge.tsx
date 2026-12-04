import { Crown } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { LEVELS } from '@/config/levels';
import { colors, radius, spacing } from '@/theme';

/** Nível compacto para cards ("Nv 5"). Versão completa no ProfileHeader. */
export function LevelBadge({ level, showName }: { level: number; showName?: boolean }) {
  const name = LEVELS.find((l) => l.level === level)?.name ?? '';
  // Lenda do FOMO (nível 7): selo que se destaca em todo o app — é o status mais difícil de conseguir
  if (level >= 7) {
    return (
      <View style={[styles.badge, styles.legend]} accessibilityLabel={`Lenda do FOMO, nível ${level}`}>
        <Crown size={11} color={colors.textOnAccent} />
        <Text variant="label" style={styles.legendText}>Lenda</Text>
      </View>
    );
  }
  if (level === 6) {
    return (
      <View style={[styles.badge, { borderColor: colors.accentPink }]} accessibilityLabel={`Nível ${level}, ${name}`}>
        <Text variant="label" style={{ color: colors.accentPink, fontSize: 11, lineHeight: 14, fontWeight: '800' }}>Nv 6{showName ? ` · ${name}` : ''}</Text>
      </View>
    );
  }
  return (
    <View style={styles.badge} accessibilityLabel={`Nível ${level}, ${name}`}>
      <Text variant="label" style={{ color: colors.textSecondary, fontSize: 11, lineHeight: 14, fontWeight: '700' }}>
        Nv {level}{showName ? ` · ${name}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.accentPink, borderColor: colors.accentPink },
  legendText: { color: colors.textOnAccent, fontSize: 11, lineHeight: 14, fontWeight: '900' },
  badge: {
    paddingHorizontal: spacing.xs + 1,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
});
