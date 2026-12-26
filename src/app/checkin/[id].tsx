import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Camera, EyeOff, ImagePlus, Lock, ShieldCheck, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DualCamera } from '@/components/camera/DualCamera';
import { Field } from '@/components/form/Field';
import { PressableScale } from '@/components/motion';
import { Button, Chip, Screen, Skeleton, StateView, Text, useToast } from '@/components/ui';
import { pickFromLibrary } from '@/features/compose/photos';
import { afterCheckin } from '@/features/presence/presenceFix';
import { spaceSelects } from '@/features/presence/radioKeys';
import { useAsync } from '@/hooks/useAsync';
import { checkinOpen, isHappeningNow } from '@/lib/events';
import { repositories } from '@/repositories';
import { colors, controlHeight, minTouch, radius, spacing } from '@/theme';
import type { CheckinVisibility, LocalPhoto } from '@/types/domain';

type Vis = Exclude<CheckinVisibility, 'followers'>;
/** Ordem: o padrão (amigos) primeiro. As descrições são as mesmas de antes; só a apresentação mudou. */
const OPTIONS: { key: Vis; title: string; desc: string }[] = [
  { key: 'friends', title: 'Amigos', desc: 'Só quem você segue e te segue de volta vê que é você.' },
  { key: 'public', title: 'Todos', desc: 'Aparece para quem abrir o rolê e no seu perfil.' },
  { key: 'private', title: 'Anônimo', desc: 'Ninguém vê que é você. Só soma no número do rolê.' },
];

/** Minutos até amanhã às 10h (máx. 24 h, como no banco). */
function untilTomorrowMorning() {
  const t = new Date();
  t.setDate(t.getDate() + (t.getHours() < 6 ? 0 : 1));
  t.setHours(10, 0, 0, 0);
  return Math.min(1440, Math.max(60, Math.round((t.getTime() - Date.now()) / 60_000)));
}
const REVEAL = [
  { key: 'now', label: 'Agora', minutes: () => 0 },
  { key: '2h', label: 'Daqui 2 h', minutes: () => 120 },
  { key: 'tomorrow', label: 'Amanhã de manhã', minutes: untilTomorrowMorning },
] as const;
type RevealKey = (typeof REVEAL)[number]['key'];

/**
 * R2a · "Tô aqui". Check-in seguro em um toque: quem vê já vem escolhido (padrão das configurações),
 * e o botão fica fixo embaixo, no alcance do polegar. Se o rolê está acontecendo agora, o próximo passo
 * é o "Como tá?" direto, sem voltar ao mapa e sem pedir a localização de novo.
 * A presença sempre soma no rolê como número (só a partir de 3 pessoas); quem vê que é você, e quando,
 * continua sendo escolha sua — pensado contra perseguição.
 */
export default function CheckinScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const event = useAsync(() => repositories.events.getById(id), [id]);
  const presence = useAsync(() => repositories.checkins.presence(id), [id]);
  const settings = useAsync(() => repositories.profiles.settings().catch(() => null), []);
  const [vis, setVis] = useState<Vis>('friends');
  const [reveal, setReveal] = useState<RevealKey>('now');
  const [photo, setPhoto] = useState<{ photo: LocalPhoto; dual: boolean } | null>(null);
  const [caption, setCaption] = useState('');
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  // trava contra toque duplo: o estado "carregando" só desativa o botão na próxima renderização
  const inFlight = useRef(false);

  // começa no que a pessoa já escolheu (check-in atual ou padrão das configurações)
  useEffect(() => {
    const me = presence.data?.me;
    const base = me?.visibility ?? settings.data?.defaultCheckinVisibility;
    if (base) setVis(base === 'followers' ? 'friends' : base);
    if (settings.data?.discreetMode) setVis('private');
    if (me?.revealAt && new Date(me.revealAt).getTime() > Date.now()) setReveal('2h');
  }, [presence.data?.me, settings.data?.defaultCheckinVisibility, settings.data?.discreetMode]);

  if (event.loading || presence.loading) {
    return (
      <Screen>
        <View style={styles.pad} accessibilityLabel="Carregando" aria-busy>
          <Skeleton height={34} width="70%" />
          <Skeleton height={controlHeight.lg} rounded={radius.button} />
          <Skeleton height={120} rounded={radius.card} />
        </View>
      </Screen>
    );
  }
  const e = event.data;
  if (!e) return <Screen><StateView title="Rolê não encontrado" description="Ele pode ter sido encerrado ou removido." actionLabel="Voltar" onAction={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></Screen>;
  if (!checkinOpen(e)) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Check-in' }} />
        <StateView icon={<Lock size={26} color={colors.textSecondary} />} title="Check-in fechado" description="O check-in abre 3 h antes do rolê e fecha 2 h depois do fim." />
      </Screen>
    );
  }

  const me = presence.data?.me ?? null;
  const discreet = !!settings.data?.discreetMode;
  const hidden = vis === 'private' || reveal !== 'now';
  const canPhoto = !hidden; // uma foto agora entregaria que você está lá
  const place = e.venueName ?? e.title;
  const live = isHappeningNow(e);
  const selected = OPTIONS.find((o) => o.key === vis)!;

  async function submit() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const minutes = vis === 'private' ? 0 : REVEAL.find((r) => r.key === reveal)!.minutes();
      await repositories.checkins.checkIn(id, vis, minutes);
      repositories.analytics.log('checkin_done', { event_id: id, state: vis, flow: 'presenca' });
      if (photo && canPhoto) {
        try {
          await repositories.stories.create({
            photo: photo.photo, eventId: id, caption: caption.trim() || null, isDual: photo.dual,
            visibility: vis === 'public' ? 'public' : 'friends',
          });
        } catch (err) {
          // o check-in já foi feito: a foto falhar não pode desfazer nem travar o fluxo
          toast(err instanceof Error ? `Check-in feito, mas a foto não subiu: ${err.message}` : 'Check-in feito, mas a foto não subiu.', 'error');
        }
      }
      if (afterCheckin(live, !me) === 'report') {
        // segue direto para o "Como tá?"; replace: voltar daqui leva para onde a pessoa estava, não para o check-in
        router.replace({ pathname: '/report/[id]', params: { id, de: 'checkin' } });
        return;
      }
      toast(vis === 'private' ? 'Check-in anônimo feito. Você soma no rolê sem aparecer.' : minutes ? 'Check-in feito. Sua presença aparece mais tarde.' : 'Check-in feito!', 'success');
      router.canGoBack() ? router.back() : router.replace({ pathname: '/event/[id]', params: { id } });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Não foi possível fazer o check-in.', 'error');
      if (err instanceof Error && /entre na sua conta/i.test(err.message)) router.push('/login');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function leave() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await repositories.checkins.checkOut(id);
      toast('Check-in apagado.', 'neutral');
      router.canGoBack() ? router.back() : router.replace('/');
    } catch {
      toast('Não foi possível apagar agora.', 'error');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function fromLibrary() {
    try {
      const [p] = await pickFromLibrary(1, 'story');
      if (p) setPhoto({ photo: p, dual: false });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Não foi possível abrir suas fotos.', 'error');
    }
  }

  return (
    <Screen bleed edges={[]}>
      <Stack.Screen options={{ title: me ? 'Seu check-in' : 'Tô aqui' }} />
      <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 140 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          {e.venueName && e.title !== e.venueName ? <Text variant="caption" tone="secondary" numberOfLines={1}>{e.title}</Text> : null}
          <Text variant="display" accessibilityRole="header">{me ? `Você está no ${place}` : `Você está no ${place}?`}</Text>
          {live && !me ? <Text variant="body" tone="secondary">Depois do check-in, uma pergunta rápida: como tá aí agora.</Text> : null}
        </View>

        {discreet ? (
          <View style={styles.note}>
            <EyeOff size={20} color={colors.textSecondary} />
            <Text variant="caption" tone="secondary" style={styles.flex}>Modo discreto ligado: seu check-in é sempre anônimo. Você muda isso em Configurações.</Text>
          </View>
        ) : (
          <View style={styles.section}>
            <Text variant="label" tone="secondary" nativeID="quem-ve">Quem vê que você está aqui</Text>
            <View style={styles.segment} accessibilityRole="radiogroup" accessibilityLabelledBy="quem-ve">
              {OPTIONS.map((o) => {
                const on = vis === o.key;
                return (
                  <PressableScale
                    key={o.key}
                    onPress={() => setVis(o.key)}
                    {...spaceSelects(() => setVis(o.key))}
                    scaleTo={0.97}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    aria-checked={on}
                    accessibilityLabel={`${o.title}. ${o.desc}`}
                    dataSet={{ focusring: '1' }}
                    style={[styles.segItem, on && styles.segOn]}
                  >
                    <Text variant="bodyStrong" style={{ color: on ? colors.onSelected : colors.chipText }}>{o.title}</Text>
                  </PressableScale>
                );
              })}
            </View>
            <Text variant="caption" tone="secondary" accessibilityLiveRegion="polite">{selected.desc}</Text>
          </View>
        )}

        {vis !== 'private' ? (
          <View style={styles.section}>
            <Text variant="label" tone="secondary">Quando seu nome aparece</Text>
            <View style={styles.chips}>
              {REVEAL.map((r) => <Chip key={r.key} label={r.label} selected={reveal === r.key} onPress={() => setReveal(r.key)} />)}
            </View>
            {reveal !== 'now' ? <Text variant="caption" tone="secondary">Até lá, ninguém vê que é você, nem em "quem tá indo".</Text> : null}
          </View>
        ) : null}

        <View style={styles.section}>
          <Text variant="label" tone="secondary">Foto do rolê · vira story de 24 h (opcional)</Text>
          {!canPhoto ? (
            <Text variant="caption" tone="muted">{vis === 'private' ? 'No modo anônimo a foto fica desligada: ela mostraria que você está aqui.' : 'Com o nome aparecendo mais tarde, a foto fica desligada para não te entregar agora.'}</Text>
          ) : photo ? (
            <View style={styles.photoRow}>
              <View style={styles.thumbWrap}>
                <Image accessibilityLabel="" source={{ uri: photo.photo.uri }} style={styles.thumb} contentFit="cover" />
                <Pressable onPress={() => setPhoto(null)} style={styles.remove} accessibilityRole="button" accessibilityLabel="Remover foto" hitSlop={8}>
                  <X size={14} color={colors.text} />
                </Pressable>
              </View>
              <View style={styles.flex}>
                <Field label="legenda (opcional)" value={caption} onChangeText={setCaption} max={140} placeholder="como tá aí?" />
              </View>
            </View>
          ) : (
            <View style={styles.row}>
              <View style={styles.flex}><Button label="Câmera" variant="secondary" size="md" icon={<Camera size={16} color={colors.text} />} onPress={() => setCamera(true)} fullWidth /></View>
              <View style={styles.flex}><Button label="Galeria" variant="secondary" size="md" icon={<ImagePlus size={16} color={colors.text} />} onPress={fromLibrary} fullWidth /></View>
            </View>
          )}
        </View>

        <View style={styles.note}>
          <ShieldCheck size={18} color={colors.textSecondary} />
          <Text variant="caption" tone="secondary" style={styles.flex}>
            Sua presença ajuda o termômetro do rolê só como número, e o número só aparece a partir de 3 pessoas. O check-in nunca mostra sua localização exata.
          </Text>
        </View>
      </ScrollView>

      {/* Ação principal fixa embaixo: um toque, no alcance do polegar */}
      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.md }]}>
        <Button label={me ? 'Atualizar check-in' : 'Tô aqui'} loading={busy} loadingLabel={me ? 'Salvando…' : 'Fazendo check-in…'} onPress={submit} fullWidth />
        {me ? <Button label="Apagar meu check-in" variant="ghost" size="md" onPress={leave} disabled={busy} /> : null}
      </View>
      <DualCamera format="story" visible={camera} onClose={() => setCamera(false)} onDone={(p, dual) => { setCamera(false); setPhoto({ photo: p, dual }); }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.xl },
  head: { gap: spacing.sm },
  section: { gap: spacing.sm },
  segment: { flexDirection: 'row', padding: spacing.xs, gap: spacing.xs, borderRadius: radius.button, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle },
  segItem: { flex: 1, minHeight: minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  segOn: { backgroundColor: colors.selected },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: { flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle, alignItems: 'flex-start' },
  flex: { flex: 1, gap: spacing.xxs },
  row: { flexDirection: 'row', gap: spacing.sm },
  photoRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  thumbWrap: { width: 96, height: 128 },
  thumb: { width: 96, height: 128, borderRadius: radius.control },
  remove: { position: 'absolute', top: 0, right: 0, width: minTouch, height: minTouch, borderRadius: radius.pill, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: spacing.xs, paddingHorizontal: spacing.lg, paddingTop: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.borderSubtle },
});
