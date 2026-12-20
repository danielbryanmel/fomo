import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { CalendarPlus, ExternalLink, MapPin, Navigation, UserCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { EventCard } from '@/components/event/EventCard';
import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { VenueCover } from '@/components/VenueCover';
import { PostGrid } from '@/components/post/PostGrid';
import { Appear } from '@/components/motion';
import { Button, Screen, Skeleton, StateView, Text, useToast } from '@/components/ui';
import { VENUE_KIND } from '@/features/venues/labels';
import { VenueNowBlock } from '@/features/venues/VenueNowBlock';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';

/**
 * Página do lugar (bar, balada, casa de show). Dados cadastrados pela equipe com fonte;
 * lotação ao vivo só existe quando há um rolê acontecendo ali.
 */
export default function VenueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const venue = useAsync(() => repositories.venues.getById(id), [id]);
  const events = useAsync(async () => (venue.data ? repositories.venues.upcomingEvents(venue.data) : []), [venue.data?.id]);
  const v = venue.data;
  // fotos da galera: posts com foto dos rolês deste lugar (cada um respeita quem pode ver)
  const photos = useAsync(async () => {
    if (!venue.data) return [];
    const ids = await repositories.venues.recentEventIds(venue.data).catch(() => [] as string[]);
    return repositories.posts.listByEvents(ids).catch(() => []);
  }, [venue.data?.id]);
  const credit = useAsync(() => repositories.venues.credit(id).catch(() => null), [id]);
  const cover = (photos.data ?? []).find((p) => p.photos.length)?.photos[0] ?? null;
  const toast = useToast();
  const [opening, setOpening] = useState(false);
  const settings = useAsync(() => repositories.profiles.settings().catch(() => null), []);
  const isMod = !!settings.data?.isModerator;
  async function takeDown() {
    if (!v) return;
    try {
      await repositories.venues.moderate(v.id, false);
      toast('Lugar tirado do mapa.', 'success');
      router.canGoBack() ? router.back() : router.replace('/');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível agora.', 'error');
    }
  }
  // "Tô aqui": usa o rolê de agora deste lugar (ou abre a noite dele) e vai para o check-in
  const here = async () => {
    if (!v || opening) return;
    setOpening(true);
    try {
      const eventId = await repositories.venues.openNight(v.id);
      router.push({ pathname: '/checkin/[id]', params: { id: eventId } });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível abrir o check-in.';
      if (/entre na sua conta/i.test(msg)) router.push('/login');
      else toast(msg, 'error');
    } finally {
      setOpening(false);
    }
  };

  if (venue.loading) return <Screen><Skeleton height={180} rounded={radius.lg} /></Screen>;
  if (!v) return <Screen><StateView title="Lugar não encontrado" actionLabel="Voltar" onAction={() => router.back()} /></Screen>;

  const maps = Platform.OS === 'ios'
    ? `http://maps.apple.com/?q=${encodeURIComponent(v.name)}&ll=${v.latitude},${v.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name}, ${v.address}`)}`;
  const checked = new Date(`${v.checkedAt}T12:00:00`).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '');

  return (
    <Screen bleed edges={['bottom']}>
      <Stack.Screen options={{ headerShown: true, title: '' }} />
      <ScrollView contentContainerStyle={styles.pad}>
        {cover ? (
          <View style={styles.cover}>
            <Image source={cover.source} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
            <View style={styles.coverShade} />
            <Text variant="caption" style={styles.coverLabel}>Foto da galera</Text>
          </View>
        ) : (
          <View style={styles.cover}>
            <VenueCover kind={v.kind} seed={v.id} name={v.name} style={StyleSheet.absoluteFill} />
            <View style={styles.coverPill}><Text variant="caption" style={styles.coverPillText}>Capa ilustrada · sem fotos ainda</Text></View>
          </View>
        )}
        <Appear style={{ gap: spacing.sm }}>
          <View style={styles.tag}>
            <CategoryGlyph kind={v.kind} size={14} color={colors.onSelected} strokeWidth={2.2} decorative />
            <Text style={styles.tagText}>{VENUE_KIND[v.kind]}</Text>
          </View>
          <Text variant="hero" accessibilityRole="header">{v.name}</Text>
          <View style={styles.row}>
            <MapPin size={16} color={colors.textSecondary} />
            <Text tone="secondary" style={{ flex: 1 }}>{v.address}</Text>
          </View>
          {v.geoPrecision === 'rua' ? <Text variant="caption" tone="muted">Ponto no mapa aproximado (pela rua).</Text> : null}
          {credit.data ? (
            <Text variant="caption" tone="secondary" accessibilityRole="link"
              onPress={() => router.push({ pathname: '/u/[username]', params: { username: credit.data!.username } })}>
              Colocado no mapa por <Text variant="caption" style={{ fontWeight: '800' }}>@{credit.data.username}</Text>
            </Text>
          ) : null}
        </Appear>

        <VenueNowBlock venueId={v.id} />

        {isMod ? (
          <Text variant="caption" tone="muted" onPress={() => void takeDown()} accessibilityRole="button" style={{ textDecorationLine: 'underline' }}>
            Moderação: tirar este lugar do mapa (lugar errado, duplicado ou bobagem)
          </Text>
        ) : null}
        <Button label={opening ? 'Abrindo…' : 'Tô aqui · fazer check-in'} loading={opening} icon={<UserCheck size={18} color={colors.background} />} fullWidth onPress={() => void here()} />

        <View style={styles.actions}>
          <View style={{ flex: 1 }}><Button label="Como chegar" variant="secondary" icon={<Navigation size={16} color={colors.text} />} onPress={() => void Linking.openURL(maps)} fullWidth /></View>
          <View style={{ flex: 1 }}>
            <Button label="Sugerir rolê" variant="secondary" icon={<CalendarPlus size={16} color={colors.text} />} fullWidth
              onPress={() => router.push({ pathname: '/suggest', params: { venueId: v.id } })} />
          </View>
        </View>

        <View style={{ gap: spacing.md }}>
          <Text variant="section">Próximos rolês aqui</Text>
          {events.loading ? <Skeleton height={120} rounded={radius.lg} /> : null}
          {!events.loading && !(events.data ?? []).length ? (
            <View style={styles.empty}>
              <Text tone="secondary">Nenhum rolê marcado aqui ainda. Tá no lugar? Toque em “Tô aqui” e conte como está agora.</Text>
            </View>
          ) : null}
          {(events.data ?? []).map((e) => <EventCard key={e.id} event={e} />)}
        </View>

        {(photos.data ?? []).length ? (
          <View style={{ gap: spacing.md }}>
            <Text variant="section">Fotos da galera aqui</Text>
            <PostGrid posts={photos.data ?? []} />
          </View>
        ) : null}

        <View style={styles.source}>
          <Text variant="caption" tone="muted">
            Lugar conferido em {checked}. Horário e programação mudam — confira nas redes da casa antes de ir.
          </Text>
          {v.sourceUrl ? (
            <Button label="Ver fonte" variant="ghost" icon={<ExternalLink size={14} color={colors.text} />} onPress={() => void Linking.openURL(v.sourceUrl!)} />
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.xl, paddingBottom: 80 },
  tag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.text, borderRadius: radius.xs, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { fontSize: 12, fontWeight: '800', color: colors.onSelected },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  empty: { padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  source: { gap: spacing.xs, alignItems: 'flex-start' },
  cover: { height: 200, marginHorizontal: -spacing.lg, marginTop: -spacing.lg, backgroundColor: colors.surface, overflow: 'hidden', justifyContent: 'flex-end' },
  coverShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.25)' },
  coverLabel: { margin: spacing.md, color: '#fff', fontWeight: '700' },
  // a capa ilustrada é sempre escura (nos dois temas): o selo usa cores fixas da ilustração
  coverPill: { alignSelf: 'flex-end', margin: spacing.md, backgroundColor: 'rgba(10,10,11,0.6)', borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  coverPillText: { color: '#F4F1F6', fontWeight: '600' },
});
