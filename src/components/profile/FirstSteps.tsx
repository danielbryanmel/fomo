import { router } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ProgressBar, Text } from '@/components/ui';
import { pushState } from '@/features/push/webPush';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';
import type { UserProfile } from '@/types/domain';

const KEY = 'fomo.firstSteps.hidden';

/**
 * "Primeiros passos": o que falta para o FOMO funcionar de verdade para a pessoa
 * (foto, notificações, amigos, gostos, primeiro check-in). Some quando tudo estiver feito ou ao fechar.
 */
export function FirstSteps({ profile }: { profile: UserProfile }) {
  const [state, setState] = useState<{ push: boolean; prefs: boolean; checkin: boolean } | null>(null);
  const [hidden, setHidden] = useState(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (hidden) return;
    let alive = true;
    void Promise.all([
      pushState().catch(() => 'off' as const),
      repositories.growth.myPreferences().catch(() => null),
      repositories.growth.myYear().catch(() => null),
    ]).then(([p, pr, y]) => alive && setState({ push: p === 'on', prefs: !!pr?.setAt, checkin: (y?.checkins ?? 0) > 0 }));
    return () => {
      alive = false;
    };
  }, [hidden]);

  if (hidden || !state) return null;
  const steps = [
    { done: !!profile.avatarUrl, label: 'Colocar uma foto', go: () => router.push('/settings') },
    { done: state.push, label: 'Ligar as notificações', go: () => router.push('/settings') },
    { done: profile.followingCount >= 3, label: 'Seguir 3 amigos', go: () => router.push('/people') },
    { done: state.prefs, label: 'Dizer do que você curte', go: () => router.push('/preferencias') },
    { done: state.checkin, label: 'Fazer o primeiro check-in', go: () => router.push('/aqui') },
  ];
  const n = steps.filter((s) => s.done).length;
  if (n === steps.length) return null;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.flex}>Primeiros passos · {n} de {steps.length}</Text>
        <Pressable onPress={() => { setHidden(true); try { localStorage.setItem(KEY, '1'); } catch { /* ok */ } }} style={styles.close} accessibilityRole="button" accessibilityLabel="Esconder primeiros passos">
          <X size={18} color={colors.textMuted} />
        </Pressable>
      </View>
      <ProgressBar value={n / steps.length} height={5} accessibilityLabel={`Primeiros passos: ${n} de ${steps.length}`} />
      {steps.map((s) => (
        <Pressable key={s.label} onPress={s.done ? undefined : s.go} disabled={s.done} style={({ pressed }) => [styles.step, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityState={{ checked: s.done }}>
          <View style={[styles.check, s.done && styles.checkOn]}>{s.done ? <Check size={14} color={colors.textOnAccent} /> : null}</View>
          <Text style={[styles.flex, s.done && { color: colors.textMuted, textDecorationLine: 'line-through' }]}>{s.label}</Text>
          {!s.done ? <Text variant="caption" style={{ color: colors.magentaInk, fontWeight: '800' }}>Fazer</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, gap: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 6, minHeight: 44 },
  close: { width: 44, height: 44, marginRight: -12, marginVertical: -12, alignItems: 'center', justifyContent: 'center' },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.accentPink, borderColor: colors.accentPink },
});
