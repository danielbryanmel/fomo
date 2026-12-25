import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { PanResponder, Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { StarGlyph, formatRating } from '@/components/post/RatingStars';
import { Text } from '@/components/ui/Text';
import { colors, motion } from '@/theme';

const LABELS: Record<number, string> = {
  0.5: 'Péssimo', 1: 'Fraco', 1.5: 'Fraco', 2: 'Ok', 2.5: 'Ok', 3: 'Bom', 3.5: 'Bom', 4: 'Muito bom', 4.5: 'Muito bom', 5: 'Inesquecível',
};

const SIZE = 36;

function StarButton({ i, value }: { i: number; value: number }) {
  const reduce = useReducedMotion();
  const s = useSharedValue(1);
  const fill = value >= i ? 1 : value >= i - 0.5 ? 0.5 : 0;
  useEffect(() => {
    if (fill > 0 && !reduce) s.value = withDelay((i - 1) * 40, withSequence(withTiming(1.22, { duration: 90 }), withSpring(1, motion.spring.bouncy)));
  }, [value, fill, i, reduce, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <View style={styles.hit} pointerEvents="none">
      <Animated.View style={st}>
        <StarGlyph size={SIZE} fill={fill} />
      </Animated.View>
    </View>
  );
}

/** Nota de 0,5 a 5: toque na metade esquerda da estrela para meia, na direita para inteira. */
export function StarInput({ value, onChange, showLabel = true }: { value: number; onChange: (n: number) => void; showLabel?: boolean }) {
  // toque OU arraste o dedo pelas estrelas: cada metade de estrela vale 0,5.
  // tocar de novo numa estrela cheia já escolhida vira meia (e na meia, volta a cheia).
  const width = useRef(1);
  const cur = useRef(value);
  cur.current = value;
  const startVal = useRef(value);
  const moved = useRef(false);
  const last = useRef(value);
  const at = (x: number) => Math.min(5, Math.max(0.5, Math.ceil((Math.max(0, x) / width.current) * 10) / 2));
  const set = (n: number) => {
    if (n === last.current) return;
    last.current = n;
    if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
    onChange(n);
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        moved.current = false;
        startVal.current = cur.current;
        last.current = cur.current;
        set(at(e.nativeEvent.locationX));
      },
      onPanResponderMove: (e, g) => {
        if (Math.abs(g.dx) > 6) moved.current = true;
        if (moved.current) set(at(e.nativeEvent.locationX));
      },
      onPanResponderRelease: (e) => {
        if (moved.current) return;
        const n = at(e.nativeEvent.locationX);
        // mesmo lugar da nota atual: alterna inteira <-> meia
        if (Math.ceil(n) === Math.ceil(startVal.current) && startVal.current > 0) {
          const toggled = Number.isInteger(startVal.current) ? startVal.current - 0.5 : Math.ceil(startVal.current);
          last.current = -1;
          set(toggled);
        }
      },
    }),
  ).current;
  return (
    <View style={styles.wrap}>
      <View style={styles.rowCenter}>
        <View style={styles.row} onLayout={(e) => (width.current = e.nativeEvent.layout.width || 1)} {...pan.panHandlers}
          accessibilityRole="adjustable" accessibilityLabel="Nota" accessibilityValue={{ min: 0, max: 5, now: value, text: value ? `${formatRating(value)} de 5` : 'sem nota' }}
          aria-valuemin={0} aria-valuemax={5} aria-valuenow={value} aria-valuetext={value ? `${formatRating(value)} de 5` : 'sem nota'}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => onChange(e.nativeEvent.actionName === 'increment' ? Math.min(5, value + 0.5) : Math.max(0, value - 0.5))}>
          {[1, 2, 3, 4, 5].map((i) => <StarButton key={i} i={i} value={value} />)}
        </View>
      </View>
      {showLabel && value > 0 ? (
        <Text variant="mono" tone="secondary" align="center">{formatRating(value)} · {LABELS[value] ?? ''}</Text>
      ) : showLabel ? (
        <Text variant="caption" tone="muted" align="center">Toque ou arraste o dedo. Metade da estrela vale meia.</Text>
      ) : null}
      {value > 0 ? (
        <Text variant="caption" tone="muted" align="center" onPress={() => onChange(0)} accessibilityRole="button" style={styles.clear}>Tirar nota</Text>
      ) : null}
    </View>
  );
}

export const ratingLabel = (n: number) => LABELS[n] ?? '';

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  rowCenter: { alignItems: 'center' },
  row: { flexDirection: 'row' },
  hit: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  clear: { textDecorationLine: 'underline' },
});
