import { router, Stack, useLocalSearchParams } from 'expo-router';
import { CalendarDays, MapPin, Ticket } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FomoLockup } from '@/components/brand/FomoLockup';
import { CoverArt } from '@/components/event/CoverArt';
import { Appear } from '@/components/motion';
import { Button, Screen, Skeleton, StateView, Text, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { savePendingInvite } from '@/features/invite';
import { useAsync } from '@/hooks/useAsync';
import { formatEventDate, formatPrice } from '@/lib/format';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';

/**
 * Convite com cara de ingresso: abre sem conta. "Eu vou" guarda o rolê (e, sem conta,
 * leva para criar uma e volta para cá depois).
 */
export default function InviteScreen() {
  const { id, de } = useLocalSearchParams<{ id: string; de?: string }>();
  const auth = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const event = useAsync(() => repositories.events.getById(id), [id]);
  const signedIn = auth.status === 'ready' || auth.status === 'mock';
  const [busy, setBusy] = useState<'going' | 'no' | null>(null);
  const answer = useAsync(() => (signedIn ? repositories.growth.myInviteAnswer(id).catch(() => null) : Promise.resolve(null)), [id, signedIn]);
  // o @ do link é texto livre: só aparece ("@fulano te chamou", "@fulano já sabe") se existir de verdade, e
  // como está no banco — senão qualquer um montaria um link dizendo que outra pessoa chamou
  const asked = de && /^[a-z0-9._]{2,30}$/i.test(de) ? de : null;
  const verified = useAsync(() => (asked ? repositories.profiles.canonicalUsername(asked).catch(() => null) : Promise.resolve(null)), [asked]);
  const inviter = verified.data ?? null;

  async function reply(going: boolean) {
    const e = event.data;
    if (!e || busy) return;
    if (!signedIn) {
      savePendingInvite(e.id, inviter);
      router.push('/login');
      return;
    }
    setBusy(going ? 'going' : 'no');
    try {
      await repositories.growth.answerInvite(e.id, inviter, going);
      answer.setData(() => going);
      toast(
        going
          ? `Fechado! Tá em Quero ir${inviter ? ` e @${inviter} já sabe` : ''}. A gente te lembra antes.`
          : `Respondido${inviter ? `: @${inviter} vai saber que não rola dessa vez` : ''}.`,
        going ? 'success' : 'neutral',
      );
    } catch {
      toast('Não foi possível responder agora.', 'error');
    } finally {
      setBusy(null);
    }
  }

  if (event.loading) {
    return <Screen><View style={styles.pad}><Skeleton height={520} rounded={radius.xl} /></View></Screen>;
  }
  if (!event.data) {
    return (
      <Screen>
        <StateView title="Esse convite expirou" description="O rolê pode ter sido removido. Veja o que está rolando agora no mapa."
          actionLabel="Abrir o FOMO" onAction={() => router.replace('/')} />
      </Screen>
    );
  }
  const e = event.data;
  const price = formatPrice(e.priceMinCents, e.priceMaxCents);

  return (
    <Screen bleed edges={['top']}>
      <Stack.Screen options={{ headerShown: false, title: `Convite: ${e.title}` }} />
      <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.brand}><FomoLockup size={22} /></View>

        <Appear>
          <View style={styles.ticket}>
            {e.coverUrl ? (
              <View style={styles.coverWrap}>
                <CoverArt uri={e.coverUrl} seed={e.id} category={e.category.slug} rounded={radius.lg} />
              </View>
            ) : <View style={styles.band} />}
            <View style={styles.body}>
              <Text variant="label" tone="accent">{inviter ? `@${inviter} te chamou pro rolê` : 'Você foi chamado pro rolê'}</Text>
              <Text variant="hero" style={styles.title}>{e.title}</Text>
              <Row icon={<CalendarDays size={18} color={colors.textSecondary} />} text={formatEventDate(e.startsAt)} />
              <Row icon={<MapPin size={18} color={colors.textSecondary} />} text={[e.venueName, e.address].filter(Boolean).join(' · ') || 'Local a confirmar'} />
              <Row icon={<Ticket size={18} color={colors.textSecondary} />} text={price} />
            </View>

            {/* picote do ingresso */}
            <View style={styles.cut}>
              <View style={[styles.notch, styles.notchL]} />
              <View style={styles.dash} />
              <View style={[styles.notch, styles.notchR]} />
            </View>

            <View style={styles.stub}>
              {answer.data === true ? (
                <Text variant="bodyStrong" align="center" style={{ color: colors.liveInk }}>✓ Você vai{inviter ? ` · @${inviter} já sabe` : ''}</Text>
              ) : answer.data === false ? (
                <Text variant="bodyStrong" align="center" tone="secondary">Você respondeu que não vai dessa vez</Text>
              ) : null}
              <View style={styles.answerRow}>
                <View style={styles.flex1}>
                  <Button label={answer.data === true ? 'Vou ✓' : 'Eu vou'} variant={answer.data === true ? 'secondary' : 'primary'} loading={busy === 'going'} fullWidth onPress={() => void reply(true)} />
                </View>
                {signedIn ? (
                  <View style={styles.flex1}>
                    <Button label={answer.data === false ? 'Não vou ✓' : 'Não vou'} variant="ghost" loading={busy === 'no'} fullWidth onPress={() => void reply(false)} />
                  </View>
                ) : null}
              </View>
              {signedIn ? <Text variant="caption" tone="muted" align="center">Quem te segue vê no rolê que você confirmou.</Text> : null}
              <Button label="Ver o rolê" variant="secondary" fullWidth onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })} />
              {!signedIn ? <Text variant="caption" tone="muted" align="center">Criar a conta leva 1 minuto. Depois você volta direto pra cá.</Text> : null}
            </View>
          </View>
        </Appear>

        {Platform.OS === 'web' ? (
          <View style={styles.tip}>
            <Text variant="bodyStrong">Dica pro iPhone</Text>
            <Text tone="secondary">Abra no Safari, toque em Compartilhar e em “Adicionar à Tela de Início”. Assim o FOMO vira app e te avisa quando o rolê estiver bombando.</Text>
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Row({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <View style={styles.row}>
      {icon}
      <Text tone="secondary" style={styles.flex}>{text}</Text>
    </View>
  );
}

const NOTCH = 22;
const styles = StyleSheet.create({
  answerRow: { flexDirection: 'row', gap: spacing.sm },
  flex1: { flex: 1 },
  pad: { padding: spacing.lg, gap: spacing.lg, maxWidth: 520, width: '100%', alignSelf: 'center' },
  brand: { alignItems: 'center', paddingVertical: spacing.sm },
  ticket: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' },
  coverWrap: { padding: spacing.md, paddingBottom: 0 },
  band: { height: 10, backgroundColor: colors.accent },
  body: { padding: spacing.lg, gap: spacing.sm },
  title: { fontSize: 30, lineHeight: 33, textTransform: 'uppercase', marginBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  cut: { height: NOTCH, flexDirection: 'row', alignItems: 'center' },
  notch: { width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.background },
  notchL: { marginLeft: -NOTCH / 2 },
  notchR: { marginRight: -NOTCH / 2 },
  dash: { flex: 1, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong, marginHorizontal: spacing.sm },
  stub: { padding: spacing.lg, gap: spacing.sm },
  tip: { gap: 4, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
});
