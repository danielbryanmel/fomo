import { router, usePathname } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { colors, hitTarget, radius, spacing } from '@/theme';
import { registerConsentPrompt, TERMS_VERSION } from './consent';

/** As duas confirmações: 18+ e Termos/Privacidade. Usadas na folha e na criação do perfil. */
export function ConsentChecks({
  adult, terms, onAdult, onTerms, onOpenTerms,
}: { adult: boolean; terms: boolean; onAdult: (v: boolean) => void; onTerms: (v: boolean) => void; onOpenTerms: () => void }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <CheckRow checked={adult} onChange={onAdult} label="Tenho 18 anos ou mais" />
      <CheckRow
        checked={terms}
        onChange={onTerms}
        label="Li e aceito os Termos de uso e a Política de privacidade"
      />
      <Pressable onPress={onOpenTerms} accessibilityRole="link" hitSlop={8} style={{ alignSelf: 'flex-start' }}>
        <Text variant="caption" tone="primary" style={{ textDecorationLine: 'underline' }}>Ler os Termos e a Privacidade</Text>
      </Pressable>
    </View>
  );
}

function CheckRow({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
    >
      <View style={[styles.box, checked && styles.boxOn]}>{checked ? <Check size={16} color={colors.background} strokeWidth={3} /> : null}</View>
      <Text style={{ flex: 1 }}>{label}</Text>
    </Pressable>
  );
}

/**
 * Folha de aceite por ação. Aparece só quando a pessoa tenta algo que exige os Termos
 * (check-in, contar como está, publicar, comentar, mensagem, grupo, criar lugar...).
 * Mapa, busca e lugares nunca chamam isto.
 */
export function ConsentHost() {
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const pending = useRef<((ok: boolean) => void) | null>(null);
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false); // foi ler os termos: some e volta quando sair da tela
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // R2a: a folha sobe por baixo do dedo. Um toque duplo no botão que a abriu caía em "Agora não" (mesma altura)
  // e recusava os Termos sem a pessoa ver. Fechar sem aceitar só vale depois de um instante.
  const openedAt = useRef(0);
  useEffect(() => {
    registerConsentPrompt(
      () =>
        new Promise<boolean>((resolve) => {
          pending.current = resolve;
          setAdult(false);
          setTerms(false);
          setError(null);
          setReading(false);
          openedAt.current = Date.now();
          setOpen(true);
        }),
    );
    return () => registerConsentPrompt(null);
  }, []);

  // volta a mostrar a folha quando a pessoa sair da tela dos termos
  const sawLegal = useRef(false);
  useEffect(() => {
    if (!reading) return;
    if (path === '/legal') sawLegal.current = true;
    else if (sawLegal.current) {
      sawLegal.current = false;
      setReading(false);
    }
  }, [path, reading]);

  function finish(ok: boolean) {
    if (!ok && Date.now() - openedAt.current < 600) return;
    pending.current?.(ok);
    pending.current = null;
    setOpen(false);
  }

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await auth.acceptTerms();
      finish(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={open && !reading} transparent animationType="fade" onRequestClose={() => finish(false)}>
      <Pressable style={styles.backdrop} onPress={() => finish(false)} accessibilityLabel="Agora não" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]} accessibilityViewIsModal>
        <Text variant="mono" tone="muted">termos · versão {TERMS_VERSION}</Text>
        <Text variant="headline">Antes de participar</Text>
        <Text tone="secondary">
          Explorar o mapa e os lugares continua livre. Para fazer check-in, contar como está um lugar, publicar ou mandar
          mensagem, confirme uma vez:
        </Text>
        <ConsentChecks
          adult={adult}
          terms={terms}
          onAdult={setAdult}
          onTerms={setTerms}
          onOpenTerms={() => {
            setReading(true);
            router.push('/legal');
          }}
        />
        {error ? <Text tone="danger" accessibilityRole="alert">{error}</Text> : null}
        <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
          <Button label="Aceitar e continuar" fullWidth loading={busy} disabled={!adult || !terms} onPress={() => void accept()} />
          <Button label="Agora não" variant="ghost" fullWidth onPress={() => finish(false)} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 520, alignSelf: 'center', width: '100%',
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, padding: spacing.xl, gap: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: hitTarget },
  box: {
    width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.borderStrong,
    alignItems: 'center', justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.accentPink, borderColor: colors.accentPink },
});
