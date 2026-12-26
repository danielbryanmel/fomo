import type { BottomSheetHandleProps } from '@gorhom/bottom-sheet';
import { Pressable, StyleSheet, View } from 'react-native';
import { spaceSelects } from '@/features/presence/radioKeys';
import { colors, minTouch, radius } from '@/theme';

/** data-focusring: anel de foco do teclado na web (R0). */
const focusRing = { dataSet: { focusring: '1' } } as object;

/**
 * Alça da folha do mapa (A11y · consolidação).
 *
 * Por que existe: a alça padrão do @gorhom/bottom-sheet é `accessibilityRole="adjustable"`, que na web vira
 * `role="slider"` sem `aria-valuenow/min/max` (axe: aria-required-attr), e não responde ao teclado. A folha não é um
 * controle deslizante: é uma lista que abre e fecha. Então a alça é um BOTÃO de verdade, com `aria-expanded`,
 * operável por Enter/Espaço e leitor de tela, que alterna entre recolhida e meia altura (arrastar continua igual).
 * Área de toque: altura mínima de 44 px; o traço visual continua com 36 × 4.
 */
export function MapSheetHandle({ expanded, onToggle }: BottomSheetHandleProps & { expanded: boolean; onToggle: () => void }) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={expanded ? 'Recolher lista de lugares' : 'Abrir lista de lugares'}
      accessibilityState={{ expanded }}
      // RN-web não traduz `expanded` para aria-expanded, e o Espaço não acionava este botão (o gesto da folha o consome)
      aria-expanded={expanded}
      {...spaceSelects(onToggle)}
      {...focusRing}
      style={styles.hit}
    >
      <View style={styles.bar} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { height: minTouch, alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  bar: { width: 36, height: 4, borderRadius: radius.pill, backgroundColor: colors.borderStrong },
});

/**
 * Fundo da folha sem papel de acessibilidade. O fundo padrão do gorhom é `accessible` + `adjustable` com rótulo
 * "Bottom Sheet" — um segundo "slider" fantasma (axe: aria-required-attr) e um alvo de foco sem função.
 */
export function MapSheetBackground({ style }: { style?: unknown }) {
  return <View pointerEvents="none" style={style as object} aria-hidden />;
}
