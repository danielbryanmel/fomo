import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '@/theme';

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Camada 2 (cartão dentro de cartão, controle). */
  raised?: boolean;
  /** live = borda lima: o conteúdo é sobre o que está acontecendo agora. */
  tone?: 'default' | 'live';
};

/**
 * Cartão (R0): raio 20, camada 1, borda de 1 px que separa a camada do fundo. Sem sombra nem degradê:
 * a profundidade vem da camada. No tema claro, o cartão é branco sobre o papel.
 */
export function Card({ children, style, raised, tone = 'default' }: Props) {
  return (
    <View style={[styles.card, raised && styles.raised, tone === 'live' && styles.live, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
  },
  raised: { backgroundColor: colors.surfaceRaised },
  live: { borderColor: colors.liveBorder },
});
