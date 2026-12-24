import { router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Check, LocateFixed, MapPinCheck } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { FomoIntro } from '@/components/brand/FomoIntro';
import { FomoLockup } from '@/components/brand/FomoLockup';
import { ThermoBars } from '@/components/live/ThermoBars';
import { Appear } from '@/components/motion/Appear';
import { Button, Screen, Text } from '@/components/ui';
import { completeOnboarding } from '@/features/onboarding/onboardingStore';
import { colors, heatScale, radius, spacing } from '@/theme';

/* Ilustrações dos passos — EXEMPLOS marcados como exemplo, sem nome de lugar real nem pessoa (escondidas do leitor de
   tela). Antes: casas reais (Theatro Municipal "Vazio", Central 1926 "Cheio") e um perfil fictício com "1,2 mil
   seguidores" — isso é inventar atividade, e o mapa real vazio desmentia a promessa em segundos. */

function ExampleTag() {
  return (
    <View style={styles.example}>
      <Text variant="small" tone="secondary" style={{ fontWeight: '800' }}>EXEMPLO</Text>
    </View>
  );
}

function ThermoDemo() {
  const rows: { lvl: 1 | 2 | 3 | 4; place: string; age: string }[] = [
    { lvl: 4, place: 'Uma balada', age: 'há 4 min' },
    { lvl: 3, place: 'Um bar', age: 'há 12 min' },
    { lvl: 2, place: 'Um samba', age: 'há 25 min' },
  ];
  return (
    <View style={{ gap: spacing.md }}>
      <ExampleTag />
      {rows.map((r, i) => {
        const hot = r.lvl === 4;
        return (
          <Appear key={r.lvl} delay={i * 90}>
            <View style={[styles.thermoRow, hot && { backgroundColor: colors.live }]}>
              <ThermoBars level={r.lvl} size={22} onColor={hot ? colors.textOnAccent : undefined} />
              <View style={{ flex: 1 }}>
                <Text variant="headline" style={{ textTransform: 'uppercase', color: hot ? colors.textOnAccent : colors.text }}>{heatScale[r.lvl].label}</Text>
                <Text variant="caption" style={{ color: hot ? colors.textOnAccent : colors.textSecondary }}>{r.place}</Text>
              </View>
              <Text variant="caption" style={{ color: hot ? colors.textOnAccent : colors.textSecondary, fontWeight: '700' }}>{r.age}</Text>
            </View>
          </Appear>
        );
      })}
    </View>
  );
}

function FlowDemo() {
  return (
    <View style={{ gap: spacing.md }}>
      <ExampleTag />
      <View style={[styles.card, styles.flowRow]}>
        <View style={styles.iconCircle}><MapPinCheck size={20} color={colors.text} /></View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">Tô aqui</Text>
          <Text variant="caption" tone="secondary">Confirma o lugar · localização lida uma vez</Text>
        </View>
        <Check size={18} color={colors.liveInk} strokeWidth={2.6} />
      </View>
      <View style={styles.card}>
        <Text variant="title">Como tá agora?</Text>
        <View style={styles.grid}>
          {([1, 2, 3, 4] as const).map((l) => {
            const on = l === 3;
            return (
              <View key={l} style={[styles.opt, on && { backgroundColor: heatScale[3].bg }]}>
                <View style={[styles.dot, { backgroundColor: on ? colors.textOnAccent : heatScale[l].dot }]} />
                <Text variant="headline" style={{ color: on ? colors.textOnAccent : colors.text }}>{heatScale[l].label}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function LocDemo() {
  const hoods = ['Augusta', 'Pinheiros', 'Barra Funda', 'Vila Madalena', 'Centro', 'Bixiga'];
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={[styles.card, styles.flowRow]}>
        <View style={styles.iconCircle}><LocateFixed size={20} color={colors.text} /></View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">Usar minha localização</Text>
          <Text variant="caption" tone="secondary">Para ver o que está perto. Você escolhe quando.</Text>
        </View>
      </View>
      <Text variant="caption" tone="secondary" style={{ fontWeight: '600' }}>Ou escolhe o bairro</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {hoods.map((h, i) => (
          <View key={h} style={[styles.chip, i === 0 && { backgroundColor: colors.selected }]}>
            <Text variant="label" style={{ fontWeight: i === 0 ? '700' : '600', color: i === 0 ? colors.onSelected : colors.chipText }}>{h}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

type Step = { art: ReactNode; title: string; body: string };

/** Três passos (antes quatro): o diferencial, como contribuir, e a verdade sobre o começo. Sem reputação/XP aqui. */
export const STEPS: Step[] = [
  { art: <ThermoDemo />, title: 'Onde tá bom agora.', body: 'Quem está no lugar conta como tá: lotação, fila e vibe. Todo relato mostra a hora e vale por pouco tempo. Relato velho não passa por novo.' },
  { art: <FlowDemo />, title: 'Chegou? Tô aqui → Como tá?', body: 'Um toque confirma que você está no lugar; outro diz como tá. A localização é lida uma vez, na hora, e não fica guardada.' },
  { art: <LocDemo />, title: 'No começo, o mapa é você.', body: 'O FOMO é novo. Se o mapa estiver quieto, é porque ninguém contou ainda — seu relato acende o lugar para todo mundo.' },
];

export default function Onboarding() {
  const { width } = useWindowDimensions();
  // a abertura do logo agora roda em toda abertura do app (LaunchIntro no layout raiz)
  const [intro, setIntro] = useState(false);
  const [i, setI] = useState(0);
  const step = STEPS[i]!;
  const last = i === STEPS.length - 1;

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  async function finish() {
    await completeOnboarding();
    router.replace('/');
  }

  if (intro) {
    // Abertura animada do logo; toque pula.
    return (
      <Pressable style={styles.intro} onPress={() => setIntro(false)} accessibilityRole="button" accessibilityLabel="Pular abertura">
        <FomoIntro width={Math.min(width, 520)} onDone={() => setTimeout(() => setIntro(false), 700)} />
      </Pressable>
    );
  }

  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.root}>
      <Animated.View entering={FadeIn.duration(300)} style={{ flex: 1, justifyContent: 'space-between' }}>
        <View style={{ gap: spacing.xl }}>
          <View style={styles.progress} accessibilityRole="image" accessibilityLabel={`Passo ${i + 1} de ${STEPS.length}`}>
            {STEPS.map((_, idx) => (
              <View key={idx} style={[styles.seg, idx <= i && { backgroundColor: colors.text }]} />
            ))}
          </View>
          <View style={styles.top}>
            <FomoLockup size={24} />
            {!last ? <Button label="Pular" variant="ghost" onPress={finish} /> : <View style={{ height: 54 }} />}
          </View>
          <Animated.View key={i} entering={FadeIn.duration(260)} exiting={FadeOut.duration(120)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {step.art}
          </Animated.View>
        </View>

        <View style={{ gap: spacing.md }} accessibilityLiveRegion="polite">
          <Text variant="brand" accessibilityRole="header">{step.title}</Text>
          <Text tone="secondary" style={styles.body}>{step.body}</Text>
        </View>

        <Button label={last ? 'Começar' : 'Continuar'} fullWidth onPress={() => (last ? finish() : setI(i + 1))} />
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  root: { paddingBottom: spacing.lg, maxWidth: 480, width: '100%', alignSelf: 'center' },
  progress: { flexDirection: 'row', gap: 4, paddingTop: spacing.sm },
  seg: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.surfaceRaised },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: -spacing.md },
  body: { fontSize: 17, lineHeight: 24 },
  thermoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: spacing.lg, height: 60 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  opt: { width: '48.5%', backgroundColor: colors.surfaceRaised, borderRadius: radius.lg, padding: spacing.md, gap: spacing.lg, minHeight: 76 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  example: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.badge, borderWidth: 1, borderColor: colors.borderStrong },
  flowRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
});
