import { StyleSheet, View } from 'react-native';
import { FomoLockup } from '@/components/brand/FomoLockup';
import { PressableScale } from '@/components/motion/PressableScale';
import { Text } from '@/components/ui';
import { colors, controlHeight, radius, spacing } from '@/theme';

/**
 * Topo do mapa (R1): só informa. Marca à esquerda; à direita, quantos lugares têm relato agora (toque abre a lista).
 * É o ÚNICO lugar com essa contagem (R1.1: o chip "Agora" não repete o número).
 */
export function MapTopBar({ top, count, clock, onPress }: { top: number; count: number; clock: string; onPress: () => void }) {
  return (
    <View style={[styles.top, { paddingTop: top }]} pointerEvents="box-none">
      <View style={styles.row} pointerEvents="box-none">
        <FomoLockup size={20} />
        <View style={styles.flex} pointerEvents="none" />
        <PressableScale
          onPress={onPress}
          scaleTo={0.96}
          dataSet={{ focusring: '1' }}
          style={[styles.ticker, count > 0 && styles.tickerLive]}
          accessibilityRole="button"
          accessibilityLabel={count > 0 ? `${count} ${count === 1 ? 'lugar com relato' : 'lugares com relato'} agora nesta área. Ver lista` : 'Ninguém contou ainda nesta área. Ver lugares'}
        >
          <View style={[styles.dot, { backgroundColor: count > 0 ? colors.liveInk : colors.textMuted }]} />
          <Text variant="label" style={styles.text}>{count > 0 ? `${count} ao vivo · ${clock}` : `Sem relato agora · ${clock}`}</Text>
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, minHeight: controlHeight.md },
  flex: { flex: 1 },
  ticker: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: controlHeight.md, paddingHorizontal: spacing.md,
    borderRadius: radius.pill, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.borderSubtle,
  },
  tickerLive: { borderColor: colors.liveBorder },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  text: { fontWeight: '800' },
});
