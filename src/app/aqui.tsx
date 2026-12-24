import { router, useLocalSearchParams } from 'expo-router';
import { MapPin, MapPinPlus, Radio, Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Appear } from '@/components/motion';
import { Button, Screen, StateView, Text, useToast } from '@/components/ui';
import { locationFailureReason, readPreciseFix } from '@/features/location/useLocation';
import { rememberPresenceFix } from '@/features/presence/presenceFix';
import { nearbyNightPlaces, searchPlaces, type OsmPlace } from '@/features/places/osm';
import { distanceM } from '@/lib/geo';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';
import type { GeoPoint, MapEvent, Venue } from '@/types/domain';

const box = (p: GeoPoint, d = 0.006) => ({ north: p.latitude + d, south: p.latitude - d, east: p.longitude + d, west: p.longitude - d });
const fmt = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * "Tô aqui": a pessoa acha o rolê onde está e faz check-in — mesmo que o lugar ainda não esteja no FOMO.
 * Ordem: rolês acontecendo perto → lugares do FOMO → lugares do mapa aberto (OpenStreetMap) → criar com o nome que ela digitar.
 */
export default function HereScreen() {
  const toast = useToast();
  const { de } = useLocalSearchParams<{ de?: string }>();
  const [me, setMe] = useState<GeoPoint | null>(null);
  const [locState, setLocState] = useState<'loading' | 'ok' | 'denied' | 'unavailable'>('loading');
  const [events, setEvents] = useState<MapEvent[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [osm, setOsm] = useState<OsmPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<OsmPlace[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const locate = useCallback(async () => {
    setLocState('loading');
    const f = await readPreciseFix();
    // primeira experiência: bloqueada × sem sinal pedem ações diferentes (antes, tudo era "precisamos da localização")
    if (!f) return setLocState(await locationFailureReason());
    const p = f.point;
    // R2a: esta leitura vale para o relato logo depois do check-in (memória, 3 min), sem pedir a localização de novo
    rememberPresenceFix(p, f.accuracyM);
    setMe(p);
    setLocState('ok');
    setLoading(true);
    const [ev, vn, os] = await Promise.all([
      repositories.events.listForMap({ bounds: box(p), origin: p, date: 'now', limit: 30 }).catch(() => [] as MapEvent[]),
      repositories.venues.inBounds(box(p), p).catch(() => [] as Venue[]),
      nearbyNightPlaces(p).catch(() => [] as OsmPlace[]),
    ]);
    const evNear = ev.filter((e) => e.happeningNow && distanceM(p, e) <= 400).sort((a, b) => distanceM(p, a) - distanceM(p, b));
    const vnNear = vn.filter((v) => (v.distanceM ?? distanceM(p, v)) <= 500).slice(0, 10);
    // o que já está no FOMO não aparece de novo na lista do mapa aberto
    const known = new Set([...vnNear.map((v) => norm(v.name)), ...evNear.map((e) => norm(e.venueName ?? e.title))]);
    setEvents(evNear);
    setVenues(vnNear);
    setOsm(os.filter((o) => !known.has(norm(o.name))));
    setLoading(false);
  }, []);

  useEffect(() => {
    void locate();
  }, [locate]);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!me || q.trim().length < 2) return setResults(null);
    timer.current = setTimeout(() => void searchPlaces(q, me).then(setResults).catch(() => setResults([])), 350);
  }, [q, me]);

  async function goEvent(id: string) {
    router.replace({ pathname: '/checkin/[id]', params: { id } });
  }
  async function goVenue(v: Venue) {
    setBusy(v.id);
    try {
      const ev = await repositories.venues.openNight(v.id);
      router.replace({ pathname: '/checkin/[id]', params: { id: ev } });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível abrir agora.', 'error');
    } finally {
      setBusy(null);
    }
  }
  async function addAndGo(p: { name: string; latitude: number; longitude: number; address: string | null; kind: string | null; neighborhood: string | null; osmRef: string | null }, key: string) {
    if (!me) return;
    setBusy(key);
    try {
      const vid = await repositories.venues.addPlace({ ...p, me });
      const ev = await repositories.venues.openNight(vid);
      toast(`${p.name} tá no mapa. Ficando 7 dias no ar, você ganha o selo Desbravador.`, 'success');
      router.replace({ pathname: '/checkin/[id]', params: { id: ev } });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível adicionar agora.', 'error');
    } finally {
      setBusy(null);
    }
  }

  if (locState === 'denied' || locState === 'unavailable') {
    const denied = locState === 'denied';
    return (
      <Screen edges={['bottom']}>
        <StateView icon={<MapPin size={26} color={colors.textSecondary} />}
          title={denied ? 'A localização está bloqueada' : 'Não deu para achar onde você está'}
          description={denied
            ? 'O "Tô aqui" confirma que você está no lugar com uma leitura da localização, só agora. Libere a localização para o FOMO nos ajustes do navegador ou do celular e tente de novo.'
            : 'Confira se a localização (GPS) está ligada. Em lugar fechado, perto da porta costuma funcionar melhor.'}
          actionLabel="Tentar de novo" onAction={() => void locate()} />
      </Screen>
    );
  }

  const typed = q.trim();
  const list = results ?? null;

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <View style={styles.head}>
        {de === 'story' ? (
          <View style={styles.fromStory}>
            <Text variant="bodyStrong" style={styles.flex}>Story no ar! Marca onde você tá?</Text>
            <Text variant="caption" tone="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/feed'))} accessibilityRole="button" style={{ textDecorationLine: 'underline' }}>Agora não</Text>
          </View>
        ) : null}
        <Text variant="display">Onde você tá?</Text>
        <Text tone="secondary">Escolha o lugar para fazer check-in. Se ele ainda não estiver no FOMO, ele entra no mapa agora.</Text>
      </View>

      <View style={styles.search}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput value={q} onChangeText={setQ} placeholder="Nome do bar, balada, casa de show…" placeholderTextColor={colors.textMuted}
          style={styles.input} autoCorrect={false} accessibilityLabel="Buscar lugar" returnKeyType="search" />
        {q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Limpar"><X size={18} color={colors.textSecondary} /></Pressable> : null}
      </View>

      {locState === 'loading' || (loading && !list) ? (
        <View style={styles.loading}><ActivityIndicator color={colors.accentPink} /><Text tone="secondary">{locState === 'loading' ? 'Achando onde você está — uma leitura da localização, só agora.' : 'Procurando o que tem por perto…'}</Text></View>
      ) : list ? (
        <View style={styles.section}>
          {list.map((o, i) => (
            <Appear key={o.ref} index={i}>
              <Row icon={<MapPin size={18} color={colors.textSecondary} />} title={o.name} sub={[o.label, o.address].filter(Boolean).join(' · ')} right={fmt(o.distanceM)}
                busy={busy === o.ref} onPress={() => void addAndGo({ name: o.name, latitude: o.latitude, longitude: o.longitude, address: o.address, kind: o.kind, neighborhood: o.neighborhood, osmRef: o.ref }, o.ref)} />
            </Appear>
          ))}
          {typed.length >= 2 && me ? (
            <Row icon={<MapPinPlus size={18} color={colors.accentPink} />} title={`Criar “${typed}” aqui`} sub="Usa a sua localização atual. A moderação confere depois."
              busy={busy === 'new'} onPress={() => void addAndGo({ name: typed, latitude: me.latitude, longitude: me.longitude, address: null, kind: null, neighborhood: null, osmRef: null }, 'new')} accent />
          ) : null}
        </View>
      ) : (
        <>
          {events.length ? (
            <View style={styles.section}>
              <Text variant="mono" tone="muted">rolando aqui perto</Text>
              {events.map((e, i) => (
                <Appear key={e.id} index={i}>
                  <Row icon={<Radio size={18} color={colors.accentPink} />} title={e.venueName ?? e.title} sub={e.venueName ? e.title : 'Acontecendo agora'} right={me ? fmt(distanceM(me, e)) : undefined}
                    onPress={() => void goEvent(e.id)} />
                </Appear>
              ))}
            </View>
          ) : null}
          {venues.length ? (
            <View style={styles.section}>
              <Text variant="mono" tone="muted">no fomo</Text>
              {venues.map((v, i) => (
                <Appear key={v.id} index={i}>
                  <Row icon={<MapPin size={18} color={colors.text} />} title={v.name} sub={v.address} right={me ? fmt(v.distanceM ?? distanceM(me, v)) : undefined} busy={busy === v.id} onPress={() => void goVenue(v)} />
                </Appear>
              ))}
            </View>
          ) : null}
          {osm.length ? (
            <View style={styles.section}>
              <Text variant="mono" tone="muted">outros lugares por perto</Text>
              {osm.map((o, i) => (
                <Appear key={o.ref} index={i}>
                  <Row icon={<MapPin size={18} color={colors.textSecondary} />} title={o.name} sub={[o.label, o.address].filter(Boolean).join(' · ')} right={fmt(o.distanceM)}
                    busy={busy === o.ref} onPress={() => void addAndGo({ name: o.name, latitude: o.latitude, longitude: o.longitude, address: o.address, kind: o.kind, neighborhood: o.neighborhood, osmRef: o.ref }, o.ref)} />
                </Appear>
              ))}
            </View>
          ) : null}
          {!events.length && !venues.length && !osm.length ? (
            <Text tone="secondary">Não achamos nada mapeado aqui. Digite o nome do lugar acima e crie na hora.</Text>
          ) : (
            <Text variant="caption" tone="muted">Não está na lista? Digite o nome lá em cima.</Text>
          )}
        </>
      )}
      <Button label="Atualizar minha localização" variant="ghost" onPress={() => void locate()} />
    </Screen>
  );
}

function Row({ icon, title, sub, right, onPress, busy, accent }: { icon: React.ReactNode; title: string; sub?: string | null; right?: string; onPress: () => void; busy?: boolean; accent?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [styles.row, accent && { borderColor: colors.accentPink, borderWidth: 1 }, pressed && { opacity: 0.7 }]}>
      <View style={styles.icon}>{icon}</View>
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>{title}</Text>
        {sub ? <Text variant="caption" tone="secondary" numberOfLines={1}>{sub}</Text> : null}
      </View>
      {busy ? <ActivityIndicator color={colors.accentPink} /> : right ? <Text variant="mono" tone="muted">{right}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.lg, gap: spacing.lg },
  head: { gap: spacing.sm },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, paddingVertical: 14, fontSize: 16, color: colors.text },
  loading: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  section: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised },
  flex: { flex: 1, minWidth: 0 },
  fromStory: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accentPink },
});
