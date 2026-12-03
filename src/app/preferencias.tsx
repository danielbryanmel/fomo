import { router, Stack, useLocalSearchParams } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Switch, View } from 'react-native';
import { Button, Chip, Screen, Text, useToast } from '@/components/ui';
import { readOnce } from '@/features/location/useLocation';
import { CATEGORY_OPTIONS, markPrefsAsked, STYLE_OPTIONS } from '@/features/prefs';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';

/**
 * "Do que você curte?": tipos de rolê, estilos de som e (opcional) avisos de rolê perto.
 * Aparece uma vez depois do cadastro e fica em Configurações. As notificações usam isso.
 */
export default function PreferencesScreen() {
  const { primeira } = useLocalSearchParams<{ primeira?: string }>();
  const first = primeira === '1';
  const toast = useToast();
  const [cats, setCats] = useState<string[]>([]);
  const [styles_, setStyles] = useState<string[]>([]);
  const [nearby, setNearby] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locBusy, setLocBusy] = useState(false);

  useEffect(() => {
    void repositories.growth.myPreferences().then((p) => {
      setCats(p.categories);
      setStyles(p.styles);
      setNearby(p.nearby);
    }).catch(() => {});
  }, []);

  const toggle = (list: string[], set: (v: string[]) => void, k: string) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);

  async function onNearby(on: boolean) {
    if (!on) {
      setNearby(false);
      try { await repositories.growth.setNearby(false); } catch { /* ok */ }
      return;
    }
    setLocBusy(true);
    try {
      const p = await readOnce();
      if (!p) {
        toast('Não deu para pegar sua localização. Libere o acesso nas configurações do navegador.', 'error');
        return;
      }
      await repositories.growth.setNearby(true, p.latitude, p.longitude);
      setNearby(true);
      toast('Combinado: a gente avisa quando rolar algo perto.', 'success');
    } catch {
      toast('Não foi possível ligar agora.', 'error');
    } finally {
      setLocBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      await repositories.growth.setPreferences(cats, styles_);
      markPrefsAsked();
      toast('Gostos salvos. As notificações vão seguir isso.', 'success');
      if (first) router.replace('/');
      else router.back();
    } catch {
      toast('Não foi possível salvar agora.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function skip() {
    markPrefsAsked();
    router.replace('/');
  }

  return (
    <Screen scroll edges={first ? ['top', 'bottom'] : ['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ headerShown: !first }} />
      <View style={styles.head}>
        {first ? <Text variant="mono" tone="muted">última coisa</Text> : null}
        <Text variant="display">Do que você curte?</Text>
        <Text tone="secondary">Escolha quantos quiser. A gente usa só para te avisar dos rolês certos.</Text>
      </View>

      <View style={styles.block}>
        <Text variant="label" tone="muted">TIPO DE ROLÊ</Text>
        <View style={styles.chips}>
          {CATEGORY_OPTIONS.map((o) => <Chip key={o.key} label={o.label} selected={cats.includes(o.key)} onPress={() => toggle(cats, setCats, o.key)} />)}
        </View>
      </View>

      <View style={styles.block}>
        <Text variant="label" tone="muted">SOM</Text>
        <View style={styles.chips}>
          {STYLE_OPTIONS.map((o) => <Chip key={o.key} label={o.label} selected={styles_.includes(o.key)} onPress={() => toggle(styles_, setStyles, o.key)} />)}
        </View>
      </View>

      <View style={styles.near}>
        <MapPin size={22} color={colors.accentPink} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">Rolê perto de você</Text>
          <Text variant="caption" tone="secondary">
            Um aviso por noite quando tiver rolê acontecendo a até 3 km. Guardamos só uma localização aproximada (cerca de 1 km), e você desliga quando quiser.
          </Text>
        </View>
        <Switch value={nearby} disabled={locBusy} onValueChange={(v) => void onNearby(v)} accessibilityLabel="Avisar de rolê perto de mim"
          trackColor={{ true: colors.accentPink, false: colors.surfaceRaised }} {...(Platform.OS === 'web' ? { activeThumbColor: colors.text } : {})} />
      </View>

      <View style={styles.actions}>
        <Button label="Salvar" fullWidth loading={busy} onPress={() => void save()} />
        {first ? <Button label="Agora não" variant="ghost" fullWidth onPress={skip} /> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.xl, gap: spacing.xl },
  head: { gap: spacing.sm },
  block: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  near: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  flex: { flex: 1, gap: 4 },
  actions: { gap: spacing.sm },
});
