import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { colors, controlHeight, hitTarget, motion, radius } from '@/theme';
import type { DemoState } from './Button';

const APressable = Animated.createAnimatedComponent(Pressable);
/** data-focusring liga o anel de foco do teclado na web (CSS em theme/mode.ts). */
const focusAttr = { dataSet: { focusring: '1' } } as object;

type Props = {
  icon: ReactNode;
  label: string;
  onPress?: () => void;
  /**
   * plain = só o ícone (48); filled = sobre foto (44, raio 14, fundo escuro nos dois temas);
   * glass = controle sobre o mapa (44, raio 14, vidro do tema: claro no claro, escuro no escuro).
   */
  variant?: 'plain' | 'filled' | 'glass';
  selected?: boolean;
  disabled?: boolean;
  /** "Estoura" o ícone quando passa a selecionado (curtir, salvar, seguir). */
  pop?: boolean;
  demoState?: DemoState;
};

export function IconButton({ icon, label, onPress, variant = 'plain', selected, disabled, pop, demoState }: Props) {
  const reduce = useReducedMotion();
  const press = useSharedValue(demoState === 'pressed' ? 1 : 0);
  const burst = useSharedValue(1);
  const was = useRef(selected);

  useEffect(() => {
    if (pop && selected && !was.current && !reduce) {
      burst.value = withSequence(withTiming(1.3, { duration: 110 }), withSpring(1, motion.spring.bouncy));
    }
    was.current = selected;
  }, [selected, pop, reduce, burst]);

  const filled = variant === 'filled';
  const glass = variant === 'glass';
  const dim = disabled ? 0.4 : 1;
  const anim = useAnimatedStyle(() => ({
    // movimento reduzido: sem escala, só a troca de fundo
    transform: [{ scale: (reduce ? 1 : 1 - press.value * 0.12) * burst.value }],
    // filled fica sobre foto/mapa: fundo escuro nos dois temas (ícone claro), e só escurece um pouco no toque
    backgroundColor: filled ? colors.overlay : glass ? (press.value > 0.01 ? colors.surfaceRaised : colors.glass) : press.value > 0.01 ? colors.pressed : 'transparent',
    opacity: (filled ? 1 - press.value * 0.2 : 1) * dim,
  }));

  return (
    <APressable
      {...focusAttr}
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => (press.value = withTiming(1, { duration: motion.fast }))}
      onPressOut={() => (press.value = withSpring(0, motion.spring.snappy))}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, ...(selected === undefined ? null : { selected }) }}
      hitSlop={4}
      style={[styles.base, anim, (filled || glass) && styles.filled , demoState === 'focus' && styles.focusDemo]}
    >
      {icon}
    </APressable>
  );
}

const styles = StyleSheet.create({
  base: { minWidth: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  filled: {
    minWidth: controlHeight.md,
    height: controlHeight.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  focusDemo: { outlineWidth: 3, outlineStyle: 'solid', outlineColor: colors.focus, outlineOffset: 2 },
});
