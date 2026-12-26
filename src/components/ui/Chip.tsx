import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { colors, controlHeight, minTouch, radius, spacing } from '@/theme';
import type { DemoState } from './Button';
import { Text } from './Text';

type Props = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  /** Lugar para um ponto/ícone antes do rótulo (ex.: o ponto lima de "Agora"). */
  leading?: ReactNode;
  /** 'radio' dentro de um grupo de escolha única (accessibilityRole="radiogroup"): leitor de tela anuncia "marcado". */
  role?: 'button' | 'radio';
  demoState?: DemoState;
};

/**
 * Filtro/categoria (R0). Parte visível de 36 px com raio 12; a área de toque tem 44 px
 * (a faixa transparente em volta conta como toque, inclusive na web, onde hitSlop não existe).
 * Selecionado = fundo branco, texto preto (no claro, o inverso).
 */
export function Chip({ label, selected, onPress, disabled, leading, role = 'button', demoState }: Props) {
  const [down, setDown] = useState(false);
  const pressed = (down || demoState === 'pressed') && !disabled;
  const bg = selected ? (pressed ? colors.selectedPressed : colors.selected) : pressed ? colors.surfaceRaised : colors.surface;
  const fg = disabled ? colors.textMuted : selected ? colors.onSelected : colors.chipText;
  return (
    <PressableScale
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      disabled={disabled}
      scaleTo={0.96}
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { checked: !!selected, disabled: !!disabled } : { selected: !!selected, disabled: !!disabled }}
      {...(role === 'radio' ? { 'aria-checked': !!selected } : null)}
      dataSet={{ focusring: '1' }}
      style={[styles.hit, demoState === 'focus' && styles.focusDemo]}
    >
      <View style={[styles.chip, { backgroundColor: bg }, selected ? styles.selectedBorder : styles.border, disabled && styles.disabled]}>
        {leading}
        <Text variant="label" style={{ color: fg, fontWeight: selected ? '700' : '600' }}>
          {label}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  hit: { minHeight: minTouch, minWidth: minTouch, justifyContent: 'center', borderRadius: radius.chip },
  chip: {
    minHeight: controlHeight.chip,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + spacing.xxs,
    borderRadius: radius.chip,
  },
  border: { borderWidth: 1, borderColor: colors.borderSubtle },
  selectedBorder: { borderWidth: 1, borderColor: colors.selected },
  disabled: { opacity: 0.5 },
  focusDemo: { outlineWidth: 3, outlineStyle: 'solid', outlineColor: colors.focus, outlineOffset: 0 },
});
