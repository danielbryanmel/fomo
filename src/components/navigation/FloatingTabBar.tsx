import { type ReactNode, useEffect } from 'react';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Plus } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { PressableScale } from '@/components/motion/PressableScale';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/Text';
import { colors, hitTarget, motion, spacing } from '@/theme';

const PUBLISH_ROUTE = 'publish';

function TabIcon({ focused, children }: { focused: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  const s = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    s.value = reduce ? (focused ? 1 : 0) : withSpring(focused ? 1 : 0, motion.spring.snappy);
  }, [focused, reduce, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: 1 + s.value * 0.06 }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

/** data-focusring: anel de foco do teclado na web (R0). */
const focusRing = { dataSet: { focusring: '1' } } as object;

/**
 * Barra inferior (redesign): fixa, encostada embaixo, fundo do app com linha no topo. (Nome mantido para não mexer nas rotas.)
 * R1.1: o "+" deixou de ser magenta — grafite com aro, para não disputar com a ação principal de cada tela
 * (no mapa, "Tô aqui"/"Contar" são as ações magenta). Rótulos na variante `small` do R0 (12 px), sem tamanho solto.
 * A linha é uma `tablist` e cada aba anuncia o estado selecionado; teclado ganha o anel de foco do R0.
 */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const fabSpin = useSharedValue(0);
  const fabIcon = useAnimatedStyle(() => ({ transform: [{ rotate: `${fabSpin.value * 90}deg` }] }));

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      <View style={styles.row} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const focused = state.index === index;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
              if (route.name === PUBLISH_ROUTE && !reduce) fabSpin.value = withSequence(withTiming(1, { duration: 220 }), withTiming(0, { duration: 0 }));
              navigateToTab(route.key);
            }
          };

          if (route.name === PUBLISH_ROUTE) {
            return (
              <View key={route.key} style={styles.item}>
                <PressableScale
                  onPress={onPress}
                  scaleTo={0.9}
                  // dentro da tablist, o "+" também é uma aba (é a rota publish); "button" quebrava aria-required-children
                  accessibilityRole="tab"
                  accessibilityState={{ selected: focused }}
                  accessibilityLabel={options.tabBarAccessibilityLabel ?? 'Publicar'}
                  dataSet={{ focusring: '1' }}
                  style={styles.fab}
                >
                  <Animated.View style={fabIcon}>
                    <Plus size={24} color={colors.text} strokeWidth={2.4} />
                  </Animated.View>
                </PressableScale>
              </View>
            );
          }

          const color = focused ? colors.text : colors.textMuted;
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              {...focusRing}
              style={styles.item}
            >
              <TabIcon focused={focused}>{options.tabBarIcon?.({ focused, color, size: 24 })}</TabIcon>
              <Text variant="small" style={{ color, fontWeight: focused ? '800' : '600' }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.surfaceRaised },
  row: { flexDirection: 'row', alignItems: 'center', height: 64, width: '100%', maxWidth: 560, alignSelf: 'center' },
  item: { flex: 1, height: '100%', minWidth: hitTarget, alignItems: 'center', justifyContent: 'center', gap: 3 },
  fab: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
});
