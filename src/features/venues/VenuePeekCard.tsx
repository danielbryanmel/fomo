import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { router } from 'expo-router';
import { Bookmark, MapPinned, Navigation, X } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { Button, Text } from '@/components/ui';
import { IconButton } from '@/components/ui/IconButton';
import { toggleSaved, useSavedVenues } from '@/features/saved/savedVenues';
import { useToast } from '@/components/ui/Toast';
import { ConsentDeclinedError } from '@/features/legal/consent';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import { liveDetail, liveTitle } from '@/features/live/liveText';
import { VENUE_KIND } from '@/features/venues/labels';
import { formatDistance } from '@/lib/geo';
import { repositories } from '@/repositories';
import { colors, heatScale, radius, spacing } from '@/theme';

type Props = { item: LiveVenueItem; onClose: () => void; /** Altura mínima: cobre a folha recolhida inteira. */ minHeight?: number };

export function directionsUrl(v: { name: string; latitude: number; longitude: number }) {
  return Platform.OS === 'ios'
    ? `http://maps.apple.com/?daddr=${v.latitude},${v.longitude}&q=${encodeURIComponent(v.name)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${v.latitude},${v.longitude}`;
}

/** Cartão ao tocar no pin: estado ao vivo, idade, e as três ações (ver, ir, contar). */
export function VenuePeekCard({ item: { v, view }, onClose, minHeight }: Props) {
  const saved = useSavedVenues();
  const isSaved = saved.list.some((x) => x.id === v.id);
  const toast = useToast();
  const [opening, setOpening] = useState(false);
  const live = view.freshness !== 'none';

  async function report() {
    if (opening) return;
    setOpening(true);
    repositories.analytics.log('report_started', { venue_id: v.id, source: 'map_card', has_live: live });
    try {
      // usa a noite de hoje do lugar (ou abre) — passa pelo aceite dos Termos
      const eventId = await repositories.venues.openNight(v.id);
      router.push({ pathname: '/report/[id]', params: { id: eventId } });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível agora.';
      if (/entre na sua conta/i.test(msg)) router.push('/login');
      else if (!(e instanceof ConsentDeclinedError)) toast(msg, 'error');
    } finally {
      setOpening(false);
    }
  }

  const h = view.crowd ? heatScale[view.crowd] : null;
  const openVenue = () => {
    repositories.analytics.log('venue_opened', { venue_id: v.id, source: 'map_card', has_live: live });
    router.push({ pathname: '/venue/[id]', params: { id: v.id } });
  };
  return (
    <View style={[styles.card, { minHeight }, live && h && view.freshness === 'fresh' && view.crowd === 4 && styles.hot]} accessibilityViewIsModal={false}>
      <View style={styles.handle} />
      <View style={styles.head}>
        {/* continuidade pin → cartão → ficha: o mesmo ícone de categoria nos três (forma = categoria) */}
        <View style={[styles.tile, h && live && { backgroundColor: h.bg }]}>
          <CategoryGlyph kind={v.kind} size={20} color={h && live ? h.fg : colors.text} decorative />
        </View>
        <View style={styles.flex}>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {[VENUE_KIND[v.kind], v.neighborhood, formatDistance(v.distanceM)].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="title" numberOfLines={2} accessibilityRole="header">{v.name}</Text>
        </View>
        {saved.available ? (
          // R4: salvar fica no cartão (mesmo lugar do "Fechar"); some se o banco ainda não tem o recurso
          <IconButton label={isSaved ? 'Tirar dos salvos' : 'Salvar lugar'} variant="glass" selected={isSaved}
            icon={<Bookmark size={18} color={isSaved ? colors.magentaInk : colors.textSecondary} fill={isSaved ? colors.magentaInk : 'transparent'} />}
            onPress={() => void toggleSaved(v).then((on) => toast(on ? 'Salvo em Quero ir.' : 'Tirado dos salvos.', 'success')).catch((e: Error) => toast(e.message, 'error'))} />
        ) : null}
        <IconButton label="Fechar" variant="glass" icon={<X size={18} color={colors.textSecondary} />} onPress={onClose} />
      </View>

      <View style={styles.state} accessible accessibilityLabel={`${liveTitle(view)}. ${liveDetail(view)}`}>
        {live ? (
          <Text variant="display" style={{ color: h ? h.ink : colors.text, opacity: view.freshness === 'aging' ? 0.75 : 1 }} numberOfLines={1}>
            {liveTitle(view)}
          </Text>
        ) : (
          <Text variant="headline" tone="secondary">{liveTitle(view)}</Text>
        )}
        <View style={styles.flex}>
          <Text variant="caption" tone={view.freshness === 'aging' ? 'secondary' : 'muted'}>{liveDetail(view)}</Text>
          {v.checkinsNow ? <Text variant="caption" tone="secondary">{`${v.checkinsNow} pessoas com check-in agora`}</Text> : null}
        </View>
      </View>

      <Button label="Contar como está" icon={<MapPinned size={18} color={colors.textOnAccent} />} onPress={report} loading={opening} fullWidth
        accessibilityHint="Lotação, fila e vibe de onde você está" />
      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button label="Ver lugar" variant="secondary" size="md" onPress={openVenue} fullWidth accessibilityHint="Abre a página do lugar" />
        </View>
        <View style={styles.flex}>
          <Button
            label="Como chegar"
            variant="secondary"
            size="md"
            fullWidth
            icon={<Navigation size={16} color={colors.text} />}
            onPress={() => {
              repositories.analytics.log('directions', { venue_id: v.id, source: 'map_card' });
              void Linking.openURL(directionsUrl(v));
            }}
            accessibilityHint={`Rota até ${v.name} no app de mapas`}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: 40, height: 40, borderRadius: radius.chip, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  // R1: o cartão ocupa o lugar da folha (mesma borda superior, mesmo raio), em vez de flutuar sobre o mapa
  card: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.borderSubtle,
  },
  hot: { borderColor: colors.liveBorder },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: radius.pill, backgroundColor: colors.borderStrong },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  state: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
