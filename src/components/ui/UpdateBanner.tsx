import { RefreshCw } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/Text';
import { useNewVersion } from '@/features/updates';
import { colors, radius, spacing } from '@/theme';

/** "Tem versão nova": um toque recarrega (evita tela travada pedindo um código que não existe mais). */
export function UpdateBanner() {
  const available = useNewVersion();
  const insets = useSafeAreaInsets();
  if (!available) return null;
  return (
    <Pressable onPress={() => location.reload()} accessibilityRole="button" accessibilityLabel="Atualizar o FOMO para a versão nova"
      style={({ pressed }) => [styles.pill, { top: insets.top + spacing.sm }, pressed && { opacity: 0.85 }]}>
      <RefreshCw size={16} color={colors.textOnAccent} />
      <Text style={styles.text}>Versão nova do FOMO · toque para atualizar</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { position: 'absolute', alignSelf: 'center', zIndex: 1000, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: spacing.lg, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.accentPink,
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  text: { color: colors.textOnAccent, fontWeight: '800', fontSize: 14 },
});
