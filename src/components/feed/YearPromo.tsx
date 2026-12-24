import { router } from 'expo-router';
import { ChevronRight, Sparkles } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { colors, radius, spacing } from '@/theme';

/** Em dezembro: chamada para a retrospectiva do ano (o "Wrapped" do FOMO). */
export function YearPromo() {
  const y = new Date().getFullYear();
  return (
    <Pressable onPress={() => router.push('/retrospectiva')} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]} accessibilityRole="link" accessibilityLabel={`Ver seu ${y} no rolê`}>
      <Sparkles size={22} color={colors.textOnAccent} />
      <View style={styles.flex}>
        <Text style={styles.title}>Seu {y} no rolê saiu</Text>
        <Text style={styles.sub}>Noites, lugares e sua posição no Hall. Posta no story.</Text>
      </View>
      <ChevronRight size={18} color={colors.textOnAccent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.accentPink },
  flex: { flex: 1, gap: 2 },
  title: { color: colors.textOnAccent, fontWeight: '900', fontSize: 17 },
  // sem opacidade: o preto a 85% sobre o magenta caía para 4,2:1
  sub: { color: colors.textOnAccent, fontSize: 13 },
});
