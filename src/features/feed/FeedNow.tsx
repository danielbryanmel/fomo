import { router } from 'expo-router';
import { ChevronRight, Map as MapIcon, MapPinCheck, Users } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { LiveVenueRow } from '@/components/live/LiveVenueRow';
import { PressableScale } from '@/components/motion/PressableScale';
import { Button, LiveDot, Skeleton, Text } from '@/components/ui';
import { useLiveVenues, type LiveVenueItem } from '@/features/explore/useLiveVenues';
import { quietCopy } from '@/features/firstRun/firstRun';
import { ageLabel } from '@/features/live/freshness';
import { liveA11y, liveTitle } from '@/features/live/liveText';
import { useLocation } from '@/features/location/useLocation';
import { VENUE_KIND } from '@/features/venues/labels';
import { DEFAULT_REGION, regionAround } from '@/lib/geo';
import { repositories } from '@/repositories';
import { colors, heatScale, radius, spacing } from '@/theme';
import { friendsOut, namesLine, splitNow, type FriendAt } from './feedNow';

/** data-focusring: anel de foco do teclado na web (R0). */
const focusRing = { dataSet: { focusring: '1' } } as object;
const FRIENDS_LOOKUP = 5; // amigos: consulta só os 5 lugares mais movimentados (1 chamada por lugar, já existente)

/**
 * R5 · Topo do Feed: o que está acontecendo AGORA, antes de qualquer post, ranking ou XP.
 * 1. Amigos na rua (check-in visível para você, nos lugares com relato)
 * 2. Mais movimentado perto (só fresco e Cheio/Lotado)
 * 3. Como está nos outros lugares (idade sempre visível)
 * Sem relato na área: diz isso e oferece "Tô aqui" (mesmo texto do mapa vazio).
 */
export function FeedNow() {
  const location = useLocation();
  const region = useMemo(() => (location.origin ? regionAround(location.origin, 0.05) : DEFAULT_REGION), [location.origin]);
  const live = useLiveVenues(region, location.origin, null, '', { measure: false });
  const byId = useMemo(() => new Map(live.items.map((i) => [i.v.id, i])), [live.items]);
  const now = useMemo(
    () => splitNow(live.items.map((i) => ({ id: i.v.id, name: i.v.name, crowd: i.view.crowd, freshness: i.view.freshness, ageMin: i.view.ageMin }))),
    [live.items],
  );
  const [friends, setFriends] = useState<FriendAt[]>([]);
  const topIds = [now.highlight, ...now.others].filter(Boolean).slice(0, FRIENDS_LOOKUP).map((x) => x!.id).join(',');

  useEffect(() => {
    let alive = true;
    const ids = topIds ? topIds.split(',') : [];
    if (!ids.length) { setFriends([]); return; }
    void Promise.all(ids.map((id) => repositories.venues.friendsNow(id).catch(() => null))).then((rs) => {
      if (!alive) return;
      setFriends(friendsOut(rs.filter(Boolean).map((r) => ({ venueId: r!.venueId, venueName: byId.get(r!.venueId)?.v.name ?? '', friends: r!.friends }))));
    });
    return () => { alive = false; };
    // byId muda junto com topIds
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topIds]);

  const open = (id: string) => router.push({ pathname: '/venue/[id]', params: { id } });
  const item = (id: string) => byId.get(id) as LiveVenueItem;

  if (live.loading && !live.items.length) {
    return (
      <View style={styles.block} accessibilityLabel="Carregando o que está acontecendo agora" aria-busy>
        <Skeleton height={96} rounded={radius.card} />
        <Skeleton height={56} rounded={radius.control} />
      </View>
    );
  }

  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <LiveDot />
        <Text variant="headline" style={styles.flex} accessibilityRole="header">Agora{location.neighborhood ? ` · ${location.neighborhood.name}` : ''}</Text>
        <Pressable onPress={() => router.navigate('/')} accessibilityRole="link" style={styles.link} {...focusRing}>
          <MapIcon size={16} color={colors.textSecondary} />
          <Text variant="label" tone="secondary">Mapa</Text>
        </Pressable>
      </View>

      {friends.length ? (
        <View style={styles.list}>
          {friends.slice(0, 3).map((f) => (
            <PressableScale key={f.venueId} onPress={() => open(f.venueId)} scaleTo={0.98} style={styles.friend} {...focusRing}
              accessibilityRole="button" accessibilityLabel={`${namesLine(f.names)} ${f.count === 1 ? 'está' : 'estão'} no ${f.venueName}, há ${f.sinceMin} min`}>
              <View style={styles.friendIcon}><Users size={18} color={colors.text} /></View>
              <View style={styles.flex}>
                <Text variant="bodyStrong" numberOfLines={2}>{namesLine(f.names)} {f.count === 1 ? 'está' : 'estão'} no {f.venueName}</Text>
                <Text variant="caption" tone="secondary">check-in há {f.sinceMin} min</Text>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </PressableScale>
          ))}
        </View>
      ) : null}

      {now.highlight ? <Highlight it={item(now.highlight.id)} onPress={() => open(now.highlight!.id)} /> : null}

      {now.others.length ? (
        <View>
          {now.highlight ? <Text variant="label" tone="secondary" style={styles.sub}>Como está em outros lugares</Text> : null}
          {now.others.map((o) => <LiveVenueRow key={o.id} item={item(o.id)} onPress={() => open(o.id)} />)}
        </View>
      ) : null}

      {!now.total ? <Quiet /> : null}
    </View>
  );
}

function Highlight({ it, onPress }: { it: LiveVenueItem; onPress: () => void }) {
  const h = it.view.crowd ? heatScale[it.view.crowd] : null;
  return (
    <PressableScale onPress={onPress} scaleTo={0.98} style={[styles.hl, h && { borderColor: h.dot }]} {...focusRing}
      accessibilityRole="button" accessibilityLabel={`Mais movimentado perto: ${liveA11y(it.v.name, it.view)}`}>
      <Text variant="small" style={[styles.eyebrow, { color: colors.liveInk }]}>MAIS MOVIMENTADO PERTO</Text>
      <View style={styles.hlRow}>
        <View style={[styles.tile, h && { backgroundColor: h.bg }]}><CategoryGlyph kind={it.v.kind} size={20} color={h ? h.fg : colors.text} decorative /></View>
        <View style={styles.flex}>
          <Text variant="title" numberOfLines={2}>{it.v.name}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{[VENUE_KIND[it.v.kind], it.v.neighborhood].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      <Text variant="bodyStrong">
        <Text variant="bodyStrong" style={{ color: h ? h.ink : colors.text }}>{liveTitle(it.view)}</Text>
        <Text variant="body" tone="secondary">{` · ${ageLabel(it.view.ageMin)}`}</Text>
      </Text>
    </PressableScale>
  );
}

function Quiet() {
  const copy = quietCopy({ hour: new Date().getHours(), firstTime: false });
  return (
    <View style={styles.quiet} accessibilityRole="summary">
      <Text variant="bodyStrong">{copy.title}</Text>
      <Text variant="caption" tone="secondary">{copy.body}</Text>
      <Button label={copy.cta} size="md" icon={<MapPinCheck size={16} color={colors.textOnAccent} />} onPress={() => router.push('/aqui')} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md, marginBottom: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.xs },
  list: { gap: spacing.sm },
  friend: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle },
  friendIcon: { width: 36, height: 36, borderRadius: radius.pill, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  hl: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.liveBorder },
  eyebrow: { fontWeight: '800', letterSpacing: 0.6 },
  hlRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tile: { width: 40, height: 40, borderRadius: radius.chip, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  sub: { marginBottom: spacing.xxs },
  quiet: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface, alignItems: 'flex-start' },
});
