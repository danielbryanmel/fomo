import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, withSpring } from 'react-native-reanimated';
import { Text } from '@/components/ui/Text';
import { colors, motion, radius, spacing } from '@/theme';

type Props = { label: string; description?: string; value: boolean; onChange: (v: boolean) => void; icon?: ReactNode; disabled?: boolean; bordered?: boolean };

/** Linha com interruptor próprio (mesmo visual em iOS, Android e Web). */
export function ToggleRow({ label, description, value, onChange, icon, disabled, bordered }: Props) {
  const v = useDerivedValue(() => withSpring(value ? 1 : 0, motion.spring.snappy), [value]);
  const track = useAnimatedStyle(() => ({ backgroundColor: v.value > 0.5 ? colors.accentPink : colors.surfaceRaised }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: v.value * 20 }] }));
  return (
    <Pressable
      onPress={() => { if (!disabled) onChange(!value); }}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled: !!disabled }}
      // RN-web não traduz `checked` para aria-checked em role=switch (axe: aria-required-attr)
      aria-checked={value}
      accessibilityLabel={label}
      accessibilityHint={description}
      style={[styles.row, bordered && styles.bordered, disabled && styles.disabled]}
    >
      {icon}
      <View style={styles.text}>
        <Text variant="bodyStrong">{label}</Text>
        {description ? <Text variant="caption" tone="secondary">{description}</Text> : null}
      </View>
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  bordered: { borderWidth: 1, borderColor: colors.border },
  disabled: { opacity: 0.6 },
  text: { flex: 1, gap: 2 },
  track: { width: 48, height: 28, borderRadius: 14, padding: 3, borderWidth: 1, borderColor: colors.border },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.text },
});
