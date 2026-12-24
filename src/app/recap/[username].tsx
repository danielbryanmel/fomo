import { Image } from 'expo-image';
import { FomoLockup } from '@/components/brand/FomoLockup';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ImagePlus, MoonStar, Share2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Appear, PressableScale } from '@/components/motion';
import { formatRating, RatingStars } from '@/components/post/RatingStars';
import { Avatar, Button, Chip, Screen, Skeleton, StateView, Text } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { publicUrl, shareContent } from '@/lib/external';
import { useAuth } from '@/features/auth/AuthProvider';
import { ShareCardSheet } from '@/features/share/ShareCardSheet';
import { renderRecapCard, storyCardsSupported } from '@/features/share/storyCard';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';
import type { PhotoSource, PostView, Story } from '@/types/domain';

/** A "noite" vai até as 6h: um post das 2h de sábado conta na noite de sexta. */
function nightKey(p: PostView): string {
  if (p.experienceDate) return p.experienceDate.slice(0, 10);
  return nightOf(p.createdAt);
}
function nightOf(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 6 * 3600_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function nightLabel(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(y!, m! - 1, d!).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1); // "Sábado, 21 de novembro" (não "21 De Novembro")
}
/** Versão curta para o título de marca do card: "Segunda, 23 de nov". */
function nightShort(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y!, m! - 1, d!);
  const wd = dt.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
  const mo = dt.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return `${wd}, ${d} de ${mo}`;
}

/** Retrospectiva da noite: lugares, fotos e notas de uma noite, num card para compartilhar. */
export default function RecapScreen() {
  const { username, d } = useLocalSearchParams<{ username: string; d?: string }>();
  const prof = useAsync(() => repositories.profiles.getByUsername(username), [username]);
  const posts = useAsync(async () => (prof.data ? repositories.posts.listByAuthor(prof.data.profile.id) : []), [prof.data?.profile.id]);
  const auth = useAuth();
  const isMe = !!prof.data && (prof.data.relationship.isSelf || prof.data.profile.id === auth.profile?.id);
  // seus stories também contam a noite (só você vê os que já passaram das 24 h)
  const stories = useAsync(async () => (isMe ? repositories.stories.archive().catch(() => [] as Story[]) : ([] as Story[])), [isMe]);

  const nights = useMemo(() => {
    const m = new Map<string, { posts: PostView[]; stories: Story[] }>();
    const at = (k: string) => m.get(k) ?? (m.set(k, { posts: [], stories: [] }), m.get(k)!);
    for (const p of posts.data ?? []) at(nightKey(p)).posts.push(p);
    for (const s of stories.data ?? []) at(nightOf(s.createdAt)).stories.push(s);
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [posts.data, stories.data]);
  const [picked, setPicked] = useState<string | null>(d ?? null);
  const key = picked && nights.some(([k]) => k === picked) ? picked : nights[0]?.[0];
  const nightData = nights.find(([k]) => k === key)?.[1] ?? { posts: [], stories: [] };
  const night = nightData.posts;
  // fotos da noite: as dos posts e as dos stories; você escolhe até 4 para o card
  const pool = useMemo(() => [
    ...night.flatMap((x) => x.photos.map((ph, i) => ({ id: `${x.id}:${i}`, source: ph.source as PhotoSource }))),
    ...[...nightData.stories].reverse().map((st) => ({ id: `st:${st.id}`, source: st.photo })),
  ], [night, nightData.stories]);
  const [choice, setChoice] = useState<Record<string, string[]>>({});
  const [choosing, setChoosing] = useState(false);
  const [sharing, setSharing] = useState(false);

  if (prof.loading || posts.loading || stories.loading) return <Screen><View style={styles.pad}><Skeleton height={420} rounded={radius.xl} /></View></Screen>;
  if (!prof.data) return <Screen><StateView title="Perfil não encontrado" /></Screen>;
  const p = prof.data.profile;
  if (!nights.length || !key) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Minha noite' }} />
        <StateView icon={<MoonStar size={26} color={colors.textSecondary} />} title="Nenhuma noite registrada ainda"
          description="Poste fotos dos seus rolês e a retrospectiva da noite aparece aqui." actionLabel="Postar" onAction={() => router.push('/compose')} />
      </Screen>
    );
  }

  const places = [...new Set([
    ...night.map((x) => x.event?.venueName ?? x.event?.title ?? x.placeName),
    ...nightData.stories.map((x) => x.event?.title),
  ].filter(Boolean))] as string[];
  const rated = night.filter((x) => x.rating != null);
  const avg = rated.length ? rated.reduce((a, x) => a + (x.rating ?? 0), 0) / rated.length : null;
  const chosenIds = (choice[key] ?? pool.slice(0, 4).map((x) => x.id)).filter((id) => pool.some((x) => x.id === id));
  const photos = chosenIds.map((id) => pool.find((x) => x.id === id)!).map((x) => ({ source: x.source }));
  const likes = night.reduce((a, x) => a + x.likesCount, 0);
  const moments = night.length + nightData.stories.length;
  const stats = [
    { value: String(places.length || '—'), label: places.length === 1 ? 'lugar' : 'lugares' },
    { value: avg != null ? formatRating(Math.round(avg * 2) / 2) : '—', label: 'nota média' },
    { value: String(moments), label: moments === 1 ? 'momento' : 'momentos' },
    { value: String(likes), label: 'curtidas' },
  ];
  const togglePhoto = (id: string) => setChoice((c) => {
    const cur = c[key] ?? pool.slice(0, 4).map((x) => x.id);
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 4 ? cur : [...cur, id];
    return { ...c, [key]: next };
  });
  const link = publicUrl(`/recap/${p.username}?d=${key}`);
  const shareText = `Minha noite de ${nightLabel(key)} no FOMO`;

  return (
    <Screen bleed edges={['bottom']}>
      <Stack.Screen options={{ title: 'Minha noite' }} />
      <ScrollView contentContainerStyle={styles.pad}>
        {nights.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {nights.slice(0, 20).map(([k]) => (
              <Chip key={k} selected={k === key} onPress={() => setPicked(k)}
                label={new Date(`${k}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')} />
            ))}
          </ScrollView>
        ) : null}

        <Appear key={key}>
          <View style={styles.card}>
            <View style={styles.who}>
              <FomoLockup size={18} color={colors.textOnAccent} />
              <Text variant="bodyStrong" style={{ color: colors.textOnAccent, fontWeight: '800' }}>@{p.username}</Text>
            </View>
            <Text variant="caption" style={{ color: colors.textOnAccent, fontWeight: '700' }}>A noite de</Text>
            <Text variant="brand" style={{ color: colors.textOnAccent, fontSize: 34, lineHeight: 36 }}>{nightShort(key)}.</Text>
            <View style={styles.rule} />

            {photos.length ? (
              <View style={styles.mosaic}>
                {photos.map((ph, i) => (
                  <View key={i} style={[styles.tile, photos.length === 1 && styles.tileFull, photos.length === 3 && i === 0 && styles.tileTall]}>
                    <Image accessibilityLabel="" source={ph.source} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.stats}>
              {stats.map((x) => <Stat key={x.label} value={x.value} label={x.label} />)}
            </View>
            {places.length ? (
              <View style={[styles.places, styles.ruleTop]}>
                {places.map((pl, i) => (
                  <Text key={pl} variant="bodyStrong" style={{ color: colors.textOnAccent, fontWeight: '800' }}>{i + 1}. {pl}</Text>
                ))}
              </View>
            ) : null}
          </View>
        </Appear>

        {isMe && pool.length > 1 ? (
          <View style={styles.pickWrap}>
            <Pressable onPress={() => setChoosing(!choosing)} style={styles.pickHead} accessibilityRole="button">
              <ImagePlus size={18} color={colors.text} />
              <Text variant="bodyStrong" style={styles.flex}>{choosing ? 'Pronto' : 'Escolher as fotos do card'}</Text>
              <Text variant="caption" tone="muted">{chosenIds.length}/4 · {pool.length} {pool.length === 1 ? 'foto' : 'fotos'}</Text>
            </Pressable>
            {choosing ? (
              <View style={styles.pickGrid}>
                {pool.map((x) => {
                  const n = chosenIds.indexOf(x.id);
                  return (
                    <Pressable key={x.id} onPress={() => togglePhoto(x.id)} style={[styles.pickTile, n >= 0 && styles.pickOn]} accessibilityRole="button"
                      accessibilityLabel={n >= 0 ? `Foto ${n + 1} do card` : 'Adicionar ao card'}>
                      <Image accessibilityLabel="" source={x.source} style={StyleSheet.absoluteFill} contentFit="cover" />
                      <View style={[styles.pickCheck, n >= 0 && styles.pickCheckOn]}>
                        {n >= 0 ? <Text style={styles.pickN}>{n + 1}</Text> : null}
                      </View>
                      {x.id.startsWith('st:') ? <Text style={styles.pickTag}>story</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        <Button label={storyCardsSupported() ? 'Compartilhar no story' : 'Compartilhar a noite'} variant="light" icon={<Share2 size={18} color={colors.textOnAccent} />} fullWidth
          onPress={() => (storyCardsSupported() ? setSharing(true) : void shareContent(shareText, link))} />
        <ShareCardSheet visible={sharing} onClose={() => setSharing(false)} filename={`fomo-noite-${key}.png`} text={shareText} link={link}
          make={() => renderRecapCard({ username: p.username, nightTitle: nightShort(key), photos: photos.map((x) => x.source), stats, places, site: link })} />

        {night.length ? <Text variant="section">Posts da noite</Text> : null}
        {night.map((x) => (
          <PressableScale key={x.id} style={styles.row} scaleTo={0.98} onPress={() => router.push({ pathname: '/post/[id]', params: { id: x.id } })}>
            {x.photos[0] ? <Image accessibilityLabel="" source={x.photos[0].source} style={styles.thumb} contentFit="cover" /> : <View style={[styles.thumb, styles.noThumb]}><MoonStar size={18} color={colors.textMuted} /></View>}
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={1}>{x.event?.title ?? x.placeName ?? 'Sem lugar'}</Text>
              <Text tone="secondary" numberOfLines={1}>{x.body ?? ''}</Text>
            </View>
            {x.rating != null ? <Text variant="mono">★ {formatRating(x.rating)}</Text> : null}
          </PressableScale>
        ))}
      </ScrollView>
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="title" style={{ color: colors.textOnAccent }}>{value}</Text>
      <Text variant="caption" style={{ color: colors.textOnAccent, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.md, paddingBottom: 60 },
  chips: { gap: spacing.sm },
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.accent },
  who: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md },
  rule: { height: 2, backgroundColor: colors.textOnAccent, marginTop: spacing.sm },
  ruleTop: { borderTopWidth: 2, borderTopColor: colors.textOnAccent, paddingTop: spacing.md },
  mosaic: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginVertical: spacing.sm, borderRadius: radius.lg, overflow: 'hidden' },
  tile: { width: '49%', aspectRatio: 1, backgroundColor: colors.surfaceRaised, flexGrow: 1 },
  tileFull: { width: '100%', aspectRatio: 4 / 3 },
  tileTall: { width: '100%', aspectRatio: 2 },
  stats: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: spacing.sm },
  stat: { alignItems: 'flex-start', gap: 2 },
  places: { gap: 4, marginTop: spacing.sm },
  brand: { marginTop: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.surface },
  thumb: { width: 52, height: 52, borderRadius: radius.md },
  noThumb: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised },
  flex: { flex: 1, gap: 2 },
  pickWrap: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface },
  pickHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pickTile: { width: '23.5%', aspectRatio: 3 / 4, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  pickOn: { borderWidth: 3, borderColor: colors.accent },
  pickCheck: { position: 'absolute', right: 4, top: 4, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  pickCheckOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pickN: { fontSize: 11, fontWeight: '800', color: colors.textOnAccent },
  pickTag: { position: 'absolute', left: 4, bottom: 4, fontSize: 10, fontWeight: '800', color: colors.text, backgroundColor: colors.background, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6, overflow: 'hidden' },
});
