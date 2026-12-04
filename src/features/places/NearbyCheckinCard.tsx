import { router } from 'expo-router';
import { MapPinCheck, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Appear } from '@/components/motion';
import { Text, useToast } from '@/components/ui';
import { distanceM } from '@/lib/geo';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';
import type { GeoPoint, Venue } from '@/types/domain';

const NEAR_M = 100;
const KEY = 'fomo.nearCard.';

/** "Noite" = 18h às 5h. A data da noite é a do começo dela (madrugada conta como a noite anterior). */
function nightKey(now = new Date()): string | null {
  const h = now.getHours();
  if (h >= 5 && h < 18) return null;
  const d = new Date(now);
  if (h < 5) d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

function seen(k: string) {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
}
function mark(k: string) {
  try {
    localStorage.setItem(k, '1');
  } catch {
    /* ignora */
  }
}

/**
 * À noite, se a pessoa está a até 100 m de um lugar do FOMO, oferece o check-in num toque.
 * Usa só a posição que o mapa já tem (não pede permissão), e some por aquela noite ao fechar ou tocar.
 */
export function NearbyCheckinCard({ position, accuracyM, bottom }: { position: GeoPoint | null; accuracyM: number | null; bottom: number }) {
  const [venue, setVenue] = useState<Venue | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const night = nightKey();
  const lat = position ? Math.round(position.latitude * 2000) / 2000 : null; // ~50 m: não refaz a busca a cada passo
  const lng = position ? Math.round(position.longitude * 2000) / 2000 : null;

  useEffect(() => {
    if (!night || !position || (accuracyM ?? 999) > 150) return setVenue(null);
    let alive = true;
    const d = 0.0015;
    repositories.venues
      .inBounds({ north: position.latitude + d, south: position.latitude - d, east: position.longitude + d, west: position.longitude - d }, position)
      .then((list) => {
        if (!alive) return;
        const near = list
          .map((v) => ({ v, m: distanceM(position, v) }))
          .filter((x) => x.m <= NEAR_M && !seen(`${KEY}${x.v.id}.${night}`))
          .sort((a, z) => a.m - z.m)[0];
        setVenue(near?.v ?? null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night, lat, lng, accuracyM]);

  if (!venue || !night) return null;
  const close = () => {
    mark(`${KEY}${venue.id}.${night}`);
    setVenue(null);
  };
  const go = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ev = await repositories.venues.openNight(venue.id);
      mark(`${KEY}${venue.id}.${night}`);
      router.push({ pathname: '/checkin/[id]', params: { id: ev } });
      setVenue(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível abrir o check-in.';
      if (/entre na sua conta/i.test(msg)) router.push('/login');
      else toast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Appear kind="fade" style={[styles.wrap, { bottom }]}>
      <Pressable onPress={() => void go()} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`Tá no ${venue.name}? Fazer check-in`}>
        <View style={styles.icon}>{busy ? <ActivityIndicator color={colors.accentPink} /> : <MapPinCheck size={20} color={colors.accentPink} />}</View>
        <View style={{ flex: 1 }}>
          <Text variant="label" numberOfLines={1}>Tá no {venue.name}?</Text>
          <Text variant="caption" tone="secondary">Faz check-in num toque e conta como tá.</Text>
        </View>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Agora não">
          <X size={18} color={colors.textMuted} />
        </Pressable>
      </Pressable>
    </Appear>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg,
    backgroundColor: 'rgba(10,10,11,0.92)', borderWidth: 1, borderColor: colors.accentPink,
  },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
