import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors } from '@/theme';
import { FomoIntro } from './FomoIntro';

/**
 * Abertura do logo só na PRIMEIRA vez que a pessoa abre o app neste aparelho/navegador.
 * Nas aberturas seguintes o mapa aparece direto (critério 1 da 1.0: mapa em até 2 s).
 * Mesmo na primeira vez, o app carrega por baixo (a abertura não atrasa dados nem mapa) e um toque pula.
 * Respeita "reduzir movimento". Decisão registrada em docs/release-1.0.md.
 */
export const INTRO_KEY = 'fomo.intro.v1';
let decidedThisLaunch: boolean | null = null;
/** A abertura do logo apareceu nesta execução? (separa "primeira abertura" no map_ready) */
export const introShownThisLaunch = () => decidedThisLaunch === true;

/** Web: leitura síncrona, sem piscar. Falha de storage (modo privado) = trata como já visto: nunca bloqueia o mapa. */
function seenOnWeb(): boolean {
  try {
    return typeof localStorage === 'undefined' || localStorage.getItem(INTRO_KEY) === '1';
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    if (Platform.OS === 'web') localStorage.setItem(INTRO_KEY, '1');
    else void AsyncStorage.setItem(INTRO_KEY, '1');
  } catch {
    /* sem storage: na próxima abertura a regra "falha = já visto" vale na Web */
  }
}

export function LaunchIntro() {
  const { width } = useWindowDimensions();
  const [show, setShow] = useState<boolean | null>(() => {
    if (decidedThisLaunch !== null) return false; // já decidido nesta execução (remount)
    if (Platform.OS === 'web') return !seenOnWeb();
    return null; // nativo: decide após ler o AsyncStorage (a splash cobre enquanto isso)
  });

  useEffect(() => {
    if (show !== null) {
      decidedThisLaunch = show;
      if (show) markSeen();
      void SplashScreen.hideAsync().catch(() => {});
      return;
    }
    AsyncStorage.getItem(INTRO_KEY)
      .then((v) => setShow(v !== '1'))
      .catch(() => setShow(false));
  }, [show]);

  if (!show) return null;
  return (
    <Animated.View exiting={FadeOut.duration(280)} style={[StyleSheet.absoluteFill, styles.overlay]}>
      <Pressable style={styles.fill} onPress={() => setShow(false)} accessibilityRole="button" accessibilityLabel="Pular abertura">
        <FomoIntro width={Math.min(width, 520)} onDone={() => setTimeout(() => setShow(false), 500)} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { zIndex: 1000, backgroundColor: colors.background },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
