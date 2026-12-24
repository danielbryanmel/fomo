import { cloneElement, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { colors, controlHeight, radius, spacing } from '@/theme';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'safe' | 'outline' | 'light';
type Size = 'lg' | 'md';
/** Estado forçado: só para o catálogo de componentes (/design-system) mostrar cada estado parado. */
export type DemoState = 'pressed' | 'focus';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  /** lg = 52 (padrão, barra de ação); md = 44 (compacto). */
  size?: Size;
  icon?: ReactNode;
  loading?: boolean;
  /** Texto durante o carregamento (ex.: "Enviando…"). Sem ele, o rótulo continua. */
  loadingLabel?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  demoState?: DemoState;
};

/** Fundo e texto de cada variante, normal e pressionado. Rosa = ação principal da noite; lima = agora. */
const LOOK: Record<Variant, { bg: string; bgPressed: string; fg: string; border?: string }> = {
  primary: { bg: colors.accent, bgPressed: colors.accentPressed, fg: colors.textOnAccent },
  safe: { bg: colors.live, bgPressed: colors.livePressed, fg: colors.textOnLive },
  light: { bg: colors.selected, bgPressed: colors.selectedPressed, fg: colors.onSelected },
  secondary: { bg: colors.surfaceRaised, bgPressed: colors.surfaceHigh, fg: colors.text, border: colors.borderSubtle },
  outline: { bg: 'transparent', bgPressed: colors.pressed, fg: colors.text, border: colors.borderStrong },
  ghost: { bg: 'transparent', bgPressed: colors.pressed, fg: colors.text },
  danger: { bg: 'transparent', bgPressed: colors.pressed, fg: colors.danger, border: colors.danger },
};

/**
 * Botão base (R0): raio 16, 52 px (lg) ou 44 px (md), sem gradiente.
 * Estados: padrão, pressionado (escala 0,97 + fundo do estado), foco de teclado (anel), desativado, carregando.
 * Com "reduzir movimento", a escala vira uma leve queda de opacidade (PressableScale).
 */
export function Button({ label, onPress, variant = 'primary', size = 'lg', icon, loading, loadingLabel, disabled, fullWidth, accessibilityHint, demoState }: Props) {
  const [down, setDown] = useState(false);
  const isDisabled = disabled || loading;
  const look = LOOK[variant];
  const pressed = (down || demoState === 'pressed') && !disabled;
  const fg = disabled ? colors.textMuted : look.fg;
  const text = loading && loadingLabel ? loadingLabel : label;
  return (
    <PressableScale
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      scaleTo={0.97}
      dataSet={{ focusring: '1' }}
      style={[
        styles.base,
        { minHeight: controlHeight[size], paddingHorizontal: size === 'lg' ? spacing.xl : spacing.lg },
        { backgroundColor: pressed ? look.bgPressed : look.bg },
        look.border ? { borderWidth: 1, borderColor: look.border } : null,
        fullWidth && styles.full,
        disabled && styles.disabled,
        demoState === 'focus' && styles.focusDemo,
      ]}
    >
      <View style={styles.row}>
        {loading ? (
          // o leitor de tela já ouve "ocupado" pelo accessibilityState; o círculo não precisa de nome
          <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <ActivityIndicator size="small" color={fg} />
          </View>
        ) : isValidElement(icon) && (icon.props as { color?: string }).color !== undefined ? (
          cloneElement(icon as ReactElement<{ color?: string }>, { color: fg })
        ) : (
          icon
        )}
        <Text variant="bodyStrong" style={{ color: fg, fontWeight: '800' }}>{text}</Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  full: { alignSelf: 'stretch' },
  disabled: { backgroundColor: colors.surfaceRaised, borderColor: colors.surfaceRaised },
  // o mesmo anel que o CSS de foco desenha na web (mode.ts), para o catálogo
  focusDemo: { outlineWidth: 3, outlineStyle: 'solid', outlineColor: colors.focus, outlineOffset: 2 },
});
