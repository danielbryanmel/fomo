import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, LocateOff, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '@/components/motion';
import { Button, Chip, IconButton, LiveDot, Skeleton, StateView, Text, useToast } from '@/components/ui';
import { inviteFriends } from '@/features/share/inviteFromReport';
import { CROWD_LABEL, LIVE_RULES, MUSIC_LABEL, QUEUE_LABEL, VIBE_LABEL } from '@/config/live';
import { notifyLiveChanged } from '@/features/live/liveEvents';
import { markReportedHere } from '@/features/firstRun/firstRun';
import { locationFailureReason, readPreciseFix } from '@/features/location/useLocation';
import { clearPresenceFix, FIX_MAX_AGE_MS, freshPresenceFix, rememberPresenceFix } from '@/features/presence/presenceFix';
import { spaceSelects } from '@/features/presence/radioKeys';
import { useAsync } from '@/hooks/useAsync';
import { clearlyNotLive } from '@/lib/events';
import { distanceM } from '@/lib/geo';
import { DATA_SOURCE, repositories } from '@/repositories';
import { colors, controlHeight, heatScale, radius, spacing } from '@/theme';
import type { CrowdLevel, GeoPoint, MusicLevel, QueueLevel, VibeLevel } from '@/types/domain';

type LocState = 'checking' | 'confirmed' | 'far' | 'denied' | 'unavailable' | 'demo';

const entries = <K extends string>(o: Record<K, string>) => (Object.keys(o) as K[]).map((k) => ({ key: k, label: o[k] }));
const CROWDS = [1, 2, 3, 4] as CrowdLevel[];

/**
 * R2a · "Como tá?". Relato ao vivo com a lotação em destaque (vibe e fila continuam obrigatórias, como no banco;
 * música é opcional).
 * Localização: se o "Tô aqui" leu há menos de 3 min com boa precisão, vale essa leitura (sem perguntar de novo);
 * senão, UMA leitura agora. O ponto não é salvo: o servidor compara (200 m, rolê ao vivo, intervalo) e descarta.
 */
export default function ReportScreen() {
  const { id, de } = useLocalSearchParams<{ id: string; de?: string }>();
  const fromCheckin = de === 'checkin';
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const event = useAsync(() => repositories.events.getById(id), [id]);

  const [loc, setLoc] = useState<LocState>('checking');
  const [point, setPoint] = useState<GeoPoint | null>(null);
  // quando a leitura foi feita: tela aberta por muito tempo não envia ponto velho (lê de novo antes de enviar)
  const pointAt = useRef(0);
  const [farBy, setFarBy] = useState<number | null>(null);
  const [crowd, setCrowd] = useState<CrowdLevel | null>(null);
  const [vibe, setVibe] = useState<VibeLevel | null>(null);
  const [queue, setQueue] = useState<QueueLevel | null>(null);
  const [music, setMusic] = useState<MusicLevel | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ message: string; login: boolean } | null>(null);
  /** O servidor recusou porque já há um relato desta pessoa neste rolê nos últimos 30 min (ex.: resposta perdida na rede). */
  const [already, setAlready] = useState(false);
  const [done, setDone] = useState<{ xp: number; verified: boolean; presenceXp: number } | null>(null);
  // trava contra toque duplo (o servidor também recusa um 2º relato em 30 min)
  const inFlight = useRef(false);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  async function checkLocation(force = false): Promise<{ point: GeoPoint; at: number } | null> {
    const e = event.data;
    if (!e) return null;
    setLoc('checking');
    let fix = force ? null : freshPresenceFix();
    if (!fix) {
      const f = await readPreciseFix();
      if (!f) {
        setLoc(await locationFailureReason());
        return null;
      }
      rememberPresenceFix(f.point, f.accuracyM);
      fix = { point: f.point, accuracyM: f.accuracyM, at: Date.now() };
    }
    setPoint(fix.point);
    pointAt.current = fix.at;
    const d = distanceM(fix.point, { latitude: e.latitude, longitude: e.longitude });
    if (d <= LIVE_RULES.maxDistanceM) setLoc('confirmed');
    else {
      setFarBy(Math.round(d));
      setLoc('far');
    }
    return fix;
  }

  useEffect(() => {
    if (event.data) void checkLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.data?.id]);

  async function submit() {
    if (inFlight.current || !event.data || !point || !crowd || !vibe || !queue) return;
    inFlight.current = true;
    setSending(true);
    setError(null);
    try {
      // ponto lido há mais de 3 min (tela aberta, app em segundo plano): lê de novo; longe → para aqui, sem enviar
      let at = point;
      if (Date.now() - pointAt.current > FIX_MAX_AGE_MS && loc !== 'demo') {
        const fresh = await checkLocation(true);
        if (!fresh || distanceM(fresh.point, { latitude: event.data.latitude, longitude: event.data.longitude }) > LIVE_RULES.maxDistanceM) return;
        at = fresh.point;
      }
      const r = await repositories.live.submit({ eventId: event.data.id, crowd, vibe, queue, music, location: at });
      if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      repositories.analytics.log('report_sent', { event_id: event.data.id, flow: fromCheckin ? 'presenca' : 'direto' });
      clearPresenceFix();
      notifyLiveChanged();
      markReportedHere(); // primeira experiência: o tutorial do mapa vazio não aparece mais
      setDone({ xp: r.xpPending, verified: r.presenceVerified, presenceXp: r.presenceXp });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível enviar agora.';
      if (/já informou/i.test(message)) {
        setAlready(true);
        notifyLiveChanged();
      } else setError({ message, login: /entre na sua conta/i.test(message) });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  if (event.loading) {
    return (
      <View style={[styles.root, styles.pad, { paddingTop: insets.top + spacing.lg }]} accessibilityLabel="Carregando" aria-busy>
        <Skeleton height={34} width="70%" />
        <Skeleton height={168} rounded={radius.card} />
      </View>
    );
  }
  if (!event.data) {
    return <View style={[styles.root, { paddingTop: insets.top }]}><StateView title="Rolê não encontrado" description="Ele pode ter sido encerrado ou removido." actionLabel="Fechar" onAction={close} /></View>;
  }
  const e = event.data;
  const place = e.venueName ?? e.title;
  if (clearlyNotLive(e)) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <StateView title="Este rolê não está acontecendo agora" description="Dá para contar como está só durante o rolê, no local." actionLabel="Fechar" onAction={close} />
      </View>
    );
  }

  if (already && !done) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <StateView
          title="Seu relato já está valendo"
          description={`Você contou como está o ${place} há pouco. Dá para atualizar depois de ${LIVE_RULES.cooldownMin} min.`}
          actionLabel="Voltar ao mapa"
          onAction={() => (router.canGoBack() ? router.dismissAll() : router.replace('/'))}
        />
      </View>
    );
  }

  if (done) {
    const h = crowd ? heatScale[crowd] : null;
    return (
      <View style={[styles.root, styles.donePad, { paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={styles.doneBody}>
          <View style={styles.doneIcon}><Check size={34} color={colors.textOnLive} strokeWidth={2.6} /></View>
          <Text variant="display" accessibilityRole="header">Valeu. O {place} já mudou.</Text>
          {h && crowd ? (
            <View style={styles.doneState} accessible accessibilityLabel={`Você contou: ${CROWD_LABEL[crowd]}`}>
              <View style={[styles.tag, { backgroundColor: h.bg }]}><Text variant="label" style={{ color: h.fg, fontWeight: '800' }}>{CROWD_LABEL[crowd]}</Text></View>
              <Text variant="caption" tone="secondary">é o que você contou</Text>
            </View>
          ) : null}
          <Text variant="body" tone="secondary">
            Seu relato já conta no estado do lugar para quem está decidindo onde ir. Vale por {LIVE_RULES.reportTtlMin} min.
          </Text>
          {done.verified ? (
            <View style={styles.verified}>
              <LiveDot />
              <Text variant="label" tone="live">Presença confirmada no local</Text>
            </View>
          ) : null}
          {done.xp > 0 || done.presenceXp > 0 ? (
            <Text variant="caption" tone="muted">
              {[done.xp > 0 ? `+${done.xp} xp relato` : null, done.presenceXp > 0 ? `+${done.presenceXp} xp presença` : null].filter(Boolean).join(' · ')} · confirmado após validação automática
            </Text>
          ) : null}
        </View>
        <View style={styles.doneActions}>
          <Button label="Voltar ao mapa" onPress={() => (router.canGoBack() ? router.dismissAll() : router.replace('/'))} fullWidth />
          <Button label="Chamar a galera" variant="secondary" size="md" fullWidth onPress={() => void inviteFriends(place, crowd, e.id).then((r) => {
            if (r === 'copied') toast('Link copiado.', 'success');
            else if (r === 'failed') toast('Não deu para compartilhar daqui.', 'error');
          })} />
          <Button label="Ver o rolê" variant="ghost" size="md" onPress={() => router.replace({ pathname: '/event/[id]', params: { id: e.id } })} fullWidth />
        </View>
      </View>
    );
  }

  const ready = loc === 'confirmed' || loc === 'demo';
  const missing = [!crowd && 'lotação', !vibe && 'vibe', !queue && 'fila'].filter(Boolean) as string[];
  const canSend = ready && missing.length === 0 && !sending;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.pad, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + 168 }]}>
        <View style={styles.topRow}>
          <IconButton variant="glass" label="Fechar" icon={<X size={20} color={colors.text} />} onPress={close} />
          {fromCheckin ? (
            <View style={styles.step} accessible accessibilityLabel="Check-in feito">
              <Check size={16} color={colors.liveInk} strokeWidth={2.6} />
              <Text variant="label" tone="live">Check-in feito</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.head}>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{place}</Text>
          <Text variant="display" accessibilityRole="header">Como está aqui agora?</Text>
        </View>

        <View style={styles.locLine} accessibilityLiveRegion="polite">
          {loc === 'checking' ? (
            <Text variant="caption" tone="muted">Confirmando que você está no local…</Text>
          ) : loc === 'confirmed' ? (
            <><LiveDot /><Text variant="caption" tone="live">Você está no local</Text></>
          ) : loc === 'demo' ? (
            <Text variant="caption" style={{ color: colors.warning }}>Modo demo · localização simulada</Text>
          ) : null}
        </View>

        {loc === 'far' || loc === 'denied' || loc === 'unavailable' ? (
          <View style={styles.locCard} accessibilityRole="alert">
            <LocateOff size={20} color={colors.textSecondary} />
            <View style={styles.flex}>
              <Text variant="bodyStrong">
                {loc === 'far' ? `Você está a ~${farBy} m de lá` : loc === 'denied' ? 'A localização está bloqueada' : 'Não deu para achar sua localização'}
              </Text>
              <Text variant="caption" tone="secondary">
                {loc === 'far'
                  ? `O relato vale só para quem está no local (até ${LIVE_RULES.maxDistanceM} m). Isso mantém o termômetro confiável.`
                  : loc === 'denied'
                    ? 'Libere a localização para o FOMO nos ajustes do navegador ou do celular. Usamos uma leitura só, não guardamos o ponto.'
                    : 'Confira se o GPS está ligado e tente de novo. Em lugar fechado, perto da porta costuma funcionar melhor.'}
              </Text>
              <View style={styles.locActions}>
                <Button label="Tentar de novo" variant="secondary" size="md" onPress={() => void checkLocation(true)} />
                {DATA_SOURCE === 'mock' ? <Button label="Simular (demo)" variant="ghost" size="md" onPress={() => { setPoint({ latitude: e.latitude, longitude: e.longitude }); setLoc('demo'); }} /> : null}
              </View>
            </View>
          </View>
        ) : null}

        <View style={[styles.form, !ready && styles.disabled]} pointerEvents={ready ? 'auto' : 'none'} aria-disabled={!ready}>
          {/* Lotação: o que mais importa, em destaque */}
          <View style={styles.crowdGrid} accessibilityRole="radiogroup" accessibilityLabel="Lotação">
            {CROWDS.map((k) => {
              const on = crowd === k;
              const h = heatScale[k];
              return (
                <PressableScale
                  key={k}
                  onPress={() => setCrowd(k)}
                  {...spaceSelects(() => setCrowd(k))}
                  scaleTo={0.97}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, disabled: !ready }}
                  aria-checked={on}
                  accessibilityLabel={CROWD_LABEL[k]}
                  dataSet={{ focusring: '1' }}
                  style={[styles.crowd, on ? { backgroundColor: h.bg, borderColor: h.bg } : null]}
                >
                  <View style={[styles.crowdDot, { backgroundColor: on ? h.fg : h.dot }]} />
                  <Text variant="headline" style={{ color: on ? h.fg : colors.text }}>{CROWD_LABEL[k]}</Text>
                </PressableScale>
              );
            })}
          </View>

          <ChoiceRow label="Vibe" options={entries(VIBE_LABEL)} value={vibe} onChange={setVibe} />
          <ChoiceRow label="Fila na entrada" options={entries(QUEUE_LABEL)} value={queue} onChange={setQueue} />
          <ChoiceRow label="Música (opcional)" options={entries(MUSIC_LABEL)} value={music} onChange={(m) => setMusic(music === m ? null : m)} />
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.md }]}>
        {error ? (
          <View style={styles.error} accessibilityRole="alert">
            <Text variant="caption" tone="danger" style={styles.flex}>{error.message}</Text>
            {error.login ? <Button label="Entrar" variant="secondary" size="md" onPress={() => router.push('/login')} /> : null}
          </View>
        ) : null}
        <Button label="Contar" loading={sending} loadingLabel="Enviando…" disabled={!canSend} onPress={submit} fullWidth />
        <Text variant="caption" tone="muted" align="center">
          {ready && missing.length ? `Falta escolher: ${missing.join(', ')}` : `Vale por ${LIVE_RULES.reportTtlMin} min · entra anônimo no total`}
        </Text>
      </View>
    </View>
  );
}

function ChoiceRow<K extends string>({ label, options, value, onChange }: { label: string; options: { key: K; label: string }[]; value: K | null; onChange: (k: K) => void }) {
  return (
    <View style={styles.choice}>
      <Text variant="label" tone="secondary">{label}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => <Chip key={o.key} role="radio" label={o.label} selected={value === o.key} onPress={() => onChange(o.key)} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  pad: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, minHeight: controlHeight.chip, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.liveBorder },
  head: { gap: spacing.xs },
  locLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: spacing.lg + spacing.xs, marginTop: -spacing.sm },
  locCard: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle },
  locActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, flexWrap: 'wrap' },
  form: { gap: spacing.xl },
  disabled: { opacity: 0.4 },
  crowdGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  crowd: {
    flexBasis: '47%', flexGrow: 1, minHeight: 76, alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
    borderRadius: radius.button, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle,
  },
  crowdDot: { width: 10, height: 10, borderRadius: radius.pill },
  choice: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1, gap: spacing.xs },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.borderSubtle },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  donePad: { paddingHorizontal: spacing.lg, justifyContent: 'space-between' },
  doneBody: { gap: spacing.lg },
  doneIcon: { width: 72, height: 72, borderRadius: radius.pill, backgroundColor: colors.live, alignItems: 'center', justifyContent: 'center' },
  doneState: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tag: { paddingHorizontal: spacing.md, minHeight: controlHeight.chip, justifyContent: 'center', borderRadius: radius.chip },
  verified: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start', paddingHorizontal: spacing.md, minHeight: controlHeight.chip, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.liveBorder },
  doneActions: { gap: spacing.sm },
});
