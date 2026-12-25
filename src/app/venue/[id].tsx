import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { CalendarPlus, ExternalLink, MapPin, Navigation, UserCheck } from 'lucide-react-native';
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { EventCard } from '@/components/event/EventCard';
import { PostGrid } from '@/components/post/PostGrid';
import { Appear } from '@/components/motion';
import { Button, IconButton, Screen, Skeleton, StateView, Text, useToast } from '@/components/ui';
import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { isHappeningNow } from '@/lib/events';
import { needsPlaceConfirmation } from '@/features/venues/venueState';
import { VENUE_KIND } from '@/features/venues/labels';
import { VenueNowBlock } from '@/features/venues/VenueNowBlock';
import { VenueHeaderActions } from '@/features/venues/VenueHeaderActions';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import { brand, colors, radius, spacing } from '@/theme';

/**
 * Ficha do lugar (R3). Ordem: quem é o lugar → o que dá para saber AGORA (estado principal, amigos, linha da noite)
 * → fotos da galera → próximos rolês → sobre (fonte, conferência, crédito). Ação principal fixa no rodapé: "Tô aqui".
 * Nada é inventado: cada bloco só aparece com dado real; passado (fotos, linha da noite) nunca vira "agora".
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
  const insets = useSafeAreaInsets();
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

  const eventNow = (events.data ?? []).some((e) => isHappeningNow(e));
  const unconfirmed = needsPlaceConfirmation(v, credit.data ?? null);
  const meta = [VENUE_KIND[v.kind], v.neighborhood].filter(Boolean).join(' · ');

  return (
    <Screen bleed edges={[]}>
      <Stack.Screen options={{ headerShown: true, title: '', headerRight: () => <VenueHeaderActions venue={v} /> }} />
      <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 120 }]}>
        {cover ? (
          <View style={styles.cover}>
            <Image source={cover.source} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityLabel={`Foto da galera no ${v.name}`} />
            <View style={styles.coverShade} />
            <Text variant="caption" style={styles.coverLabel}>Foto da galera</Text>
          </View>
        ) : null}

        {/* 1 · identidade: forma = categoria (mesmo ícone do pin e do cartão do mapa) */}
        <Appear style={styles.identity}>
          <View style={styles.idRow}>
            <View style={styles.tile}><CategoryGlyph kind={v.kind} size={22} color={colors.text} decorative /></View>
            <Text variant="label" tone="secondary" style={styles.flex} numberOfLines={1}>{meta}</Text>
          </View>
          <Text variant="hero" accessibilityRole="header">{v.name}</Text>
          <View style={styles.row}>
            <MapPin size={16} color={colors.textSecondary} />
            <Text tone="secondary" style={styles.flex}>{v.address}</Text>
          </View>
          {v.geoPrecision === 'rua' ? <Text variant="caption" tone="muted">Ponto no mapa aproximado (pela rua).</Text> : null}
          {unconfirmed ? (
            <View style={styles.badge} accessible accessibilityLabel="Lugar colocado pela galera, ainda não conferido pela equipe">
              <Text variant="small" tone="secondary">Colocado pela galera · ainda não conferido</Text>
            </View>
          ) : null}
        </Appear>

        {/* 2 · agora: estado principal, amigos, linha da noite e "contar como está" */}
        <VenueNowBlock venueId={v.id} eventNow={eventNow} />

        {/* 3 · fotos da galera (passado, com rótulo de passado) */}
        {(photos.data ?? []).length ? (
          <View style={styles.section}>
            <Text variant="section">Fotos da galera aqui</Text>
            <PostGrid posts={photos.data ?? []} />
          </View>
        ) : null}

        {/* 4 · próximos rolês */}
        <View style={styles.section}>
          <Text variant="section">Próximos rolês aqui</Text>
          {events.loading ? <Skeleton height={120} rounded={radius.card} /> : null}
          {!events.loading && !(events.data ?? []).length ? (
            <View style={styles.empty}>
              <Text tone="secondary">Nenhum rolê marcado aqui ainda.</Text>
              <Button label="Sugerir rolê" variant="secondary" size="md" icon={<CalendarPlus size={16} color={colors.text} />}
                onPress={() => router.push({ pathname: '/suggest', params: { venueId: v.id } })} />
            </View>
          ) : null}
          {(events.data ?? []).map((e) => <EventCard key={e.id} event={e} />)}
        </View>

        {/* 5 · sobre: de onde vem a informação e quando foi conferida */}
        <View style={styles.section}>
          <Text variant="section">Sobre o lugar</Text>
          <Text variant="caption" tone="secondary">
            {unconfirmed ? 'Lugar sugerido pela galera; a equipe ainda não conferiu.' : `Conferido pela equipe em ${checked}.`} Horário e programação mudam — confira nas redes da casa antes de ir.
          </Text>
          {credit.data ? (
            <Text variant="caption" tone="secondary" accessibilityRole="link"
              onPress={() => router.push({ pathname: '/u/[username]', params: { username: credit.data!.username } })}>
              Colocado no mapa por <Text variant="caption" style={styles.strong}>@{credit.data.username}</Text>
            </Text>
          ) : null}
          <View style={styles.links}>
            {v.sourceUrl ? (
              <Button label="Ver fonte" variant="ghost" size="md" icon={<ExternalLink size={14} color={colors.text} />} onPress={() => void Linking.openURL(v.sourceUrl!)} />
            ) : null}
            {(events.data ?? []).length ? (
              <Button label="Sugerir rolê" variant="ghost" size="md" icon={<CalendarPlus size={14} color={colors.text} />}
                onPress={() => router.push({ pathname: '/suggest', params: { venueId: v.id } })} />
            ) : null}
          </View>
          {isMod ? (
            <Text variant="caption" tone="muted" onPress={() => void takeDown()} accessibilityRole="button" style={styles.underline}>
              Moderação: tirar este lugar do mapa (lugar errado, duplicado ou bobagem)
            </Text>
          ) : null}
        </View>
      </ScrollView>

      {/* ação principal fixa: "Tô aqui" (check-in → relato, R2a); "Como chegar" ao lado, discreto */}
      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.flex}>
          <Button label={opening ? 'Abrindo…' : 'Tô aqui'} loading={opening} icon={<UserCheck size={18} color={colors.textOnAccent} />} fullWidth onPress={() => void here()} />
        </View>
        <IconButton label="Como chegar" variant="glass" icon={<Navigation size={20} color={colors.text} />} onPress={() => void Linking.openURL(maps)} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.xl },
  flex: { flex: 1, minWidth: 0 },
  identity: { gap: spacing.sm },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tile: { width: 40, height: 40, borderRadius: radius.chip, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  badge: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs, borderRadius: radius.badge, borderWidth: 1, borderColor: colors.borderStrong },
  section: { gap: spacing.md },
  empty: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface, alignItems: 'flex-start' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  strong: { fontWeight: '800' },
  underline: { textDecorationLine: 'underline', minHeight: 44, paddingVertical: spacing.sm },
  cover: { height: 200, marginHorizontal: -spacing.lg, marginTop: -spacing.lg, backgroundColor: colors.surface, overflow: 'hidden', justifyContent: 'flex-end' },
  // a foto pede sombra escura e texto claro nos dois temas
  coverShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay, opacity: 0.4 },
  coverLabel: { margin: spacing.md, color: brand.white, fontWeight: '700' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.borderSubtle },
});
