import { usePathname } from 'expo-router';
import { Share, SquarePlus, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { colors, radius, spacing, TAB_BAR_SPACE } from '@/theme';

const KEY = 'fomo.installHint.v1';
const SNOOZE_MS = 3 * 86_400_000;

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIP | null = null;
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  // Android/Chrome: guarda o convite de instalação para o botão "Instalar"
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BIP;
  });
}

function installed() {
  if (typeof window === 'undefined') return true;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
const isIOS = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
const isMobile = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

/**
 * "Instale o FOMO": quem abriu pelo navegador do celular não recebe notificação no iPhone.
 * Aparece no mapa e no feed, some por 3 dias ao fechar, e nunca aparece com o app já instalado.
 */
export function InstallBanner() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const [show, setShow] = useState(false);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || !isMobile() || installed()) return;
    try {
      const at = Number(localStorage.getItem(KEY) ?? 0);
      if (Date.now() - at < SNOOZE_MS) return;
    } catch {
      /* sem armazenamento: mostra */
    }
    const t = setTimeout(() => setShow(true), 2500);
    return () => clearTimeout(t);
  }, []);

  if (!show || !(path === '/' || path === '/feed')) return null;

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* ok */
    }
  };

  async function install() {
    if (deferred) {
      await deferred.prompt();
      const r = await deferred.userChoice.catch(() => ({ outcome: 'dismissed' }));
      deferred = null;
      if (r.outcome === 'accepted') setShow(false);
      return;
    }
    setSteps(true);
  }

  return (
    <View style={[styles.card, { bottom: TAB_BAR_SPACE + insets.bottom + spacing.sm }]} accessibilityRole="alert">
      <Pressable onPress={dismiss} hitSlop={12} style={styles.close} accessibilityRole="button" accessibilityLabel="Agora não">
        <X size={18} color={colors.textSecondary} />
      </Pressable>
      <Text variant="bodyStrong">Instale o FOMO no celular</Text>
      {steps || isIOS() ? (
        <View style={styles.steps}>
          <Text tone="secondary" variant="caption">No iPhone, sem instalar, as notificações não chegam. Leva 10 segundos:</Text>
          <View style={styles.step}>
            <Share size={18} color={colors.accentPink} />
            <Text style={styles.flex}>1. No Safari, toque em <Text style={styles.b}>Compartilhar</Text> (o quadrado com a seta, embaixo)</Text>
          </View>
          <View style={styles.step}>
            <SquarePlus size={18} color={colors.accentPink} />
            <Text style={styles.flex}>2. Toque em <Text style={styles.b}>Adicionar à Tela de Início</Text> e depois em Adicionar</Text>
          </View>
          <Text tone="secondary" variant="caption">3. Abra o FOMO pelo ícone e ative as notificações no seu perfil.</Text>
        </View>
      ) : (
        <>
          <Text tone="secondary" variant="caption">Abre mais rápido, em tela cheia, e te avisa quando o rolê bomba.</Text>
          <Button label="Instalar" onPress={() => void install()} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: spacing.lg, right: spacing.lg, zIndex: 900, gap: spacing.sm, padding: spacing.lg, paddingRight: 44,
    borderRadius: radius.lg, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.accentPink,
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  close: { position: 'absolute', top: spacing.md, right: spacing.md },
  steps: { gap: spacing.sm },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  b: { fontWeight: '800' },
});
