import { router } from 'expo-router';
import { MapPinned, Navigation, X } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Button, Text } from '@/components/ui';
import { IconButton } from '@/components/ui/IconButton';
import { useToast } from '@/components/ui/Toast';
import { ConsentDeclinedError } from '@/features/legal/consent';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import { liveDetail, liveTitle } from '@/features/live/liveText';
import { VENUE_KIND } from '@/features/venues/labels';
import { formatDistance } from '@/lib/geo';
import { repositories } from '@/repositories';
import { colors, heatScale, radius, spacing } from '@/theme';

type Props = { item: LiveVenueItem; onClose: () => void };

export function directionsUrl(v: { name: string; latitude: number; longitude: number }) {
  return Platform.OS === 'ios'
    ? `http://maps.apple.com/?daddr=${v.latitude},${v.longitude}&q=${encodeURIComponent(v.name)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${v.latitude},${v.longitude}`;
}

/** Cartão ao tocar no pin: estado ao vivo, idade, e as três ações (ver, ir, contar). */
export function VenuePeekCard({ item: { v, view }, onClose }: Props) {
  const toast = useToast();
  const [opening, setOpening] = useState(false);
  const live = view.freshness !== 'none';
  const color = view.crowd ? heatScale[view.crowd].dot : live ? colors.text : colors.textMuted;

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

  return (
    <View style={styles.card} accessibilityViewIsModal={false}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="headline" numberOfLines={1}>{v.name}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {[VENUE_KIND[v.kind], v.neighborhood, formatDistance(v.distanceM)].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <IconButton label="Fechar" icon={<X size={18} color={colors.textSecondary} />} onPress={onClose} />
      </View>

      <View style={[styles.state, { borderColor: live ? color : colors.border }]} accessible accessibilityLabel={`${liveTitle(view)}. ${liveDetail(view)}`}>
        <View style={[styles.dot, { backgroundColor: live ? color : 'transparent', borderColor: live ? 'transparent' : colors.textMuted }]} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" style={{ color: live ? colors.text : colors.textSecondary }}>{liveTitle(view)}</Text>
          <Text variant="caption" tone={view.freshness === 'aging' ? 'secondary' : 'muted'}>{liveDetail(view)}</Text>
          {v.checkinsNow ? <Text variant="caption" tone="secondary">{`${v.checkinsNow} pessoas com check-in agora`}</Text> : null}
        </View>
      </View>

      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button label="Contar como está" icon={<MapPinned size={18} color={colors.text} />} onPress={report} loading={opening} fullWidth
            accessibilityHint="Lotação, vibe e fila em três toques" />
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable
          style={styles.link}
          accessibilityRole="link"
          onPress={() => {
            repositories.analytics.log('venue_opened', { venue_id: v.id, source: 'map_card', has_live: live });
            router.push({ pathname: '/venue/[id]', params: { id: v.id } });
          }}
        >
          <Text variant="bodyStrong">Ver lugar</Text>
        </Pressable>
        <Pressable
          style={styles.link}
          accessibilityRole="link"
          accessibilityLabel={`Como chegar em ${v.name}`}
          onPress={() => {
            repositories.analytics.log('directions', { venue_id: v.id, source: 'map_card' });
            void Linking.openURL(directionsUrl(v));
          }}
        >
          <Navigation size={16} color={colors.text} />
          <Text variant="bodyStrong">Como chegar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.borderStrong },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1 },
  state: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5, backgroundColor: colors.surface },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  link: { flex: 1, flexDirection: 'row', gap: spacing.xs, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
});
