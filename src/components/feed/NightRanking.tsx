import { router } from 'expo-router';
import { ChevronRight, Crown, Share2, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ShareCardSheet } from '@/features/share/ShareCardSheet';
import { renderRankingCard, storyCardsSupported } from '@/features/share/storyCard';
import { publicUrl } from '@/lib/external';
import { Text } from '@/components/ui/Text';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import type { NightRankItem } from '@/repositories';
import { colors, heatScale, radius, spacing } from '@/theme';

const MEDAL = ['1º', '2º', '3º'];
const clampHeat = (n: number | null) => (n ? (Math.min(4, Math.max(1, Math.round(n))) as 1 | 2 | 3 | 4) : null);

/** "Ontem à noite · Top 3": os rolês que mais movimentaram a noite passada. Some se não teve movimento. */
export function NightRanking() {
  const list = useAsync(() => repositories.growth.nightRanking().catch(() => [] as NightRankItem[]), []);
  const items = list.data ?? [];
  const [card, setCard] = useState(false);
  if (!items.length) return null;
  // a noite de ontem (antes das 6h, ainda conta a anterior)
  const night = new Date(Date.now() - 6 * 3600_000 - 24 * 3600_000);
  const nightTitle = night.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
  const canShare = storyCardsSupported();
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Trophy size={16} color={colors.accentPink} />
        <Text variant="bodyStrong">Ontem à noite</Text>
        <Text tone="secondary" variant="caption" style={styles.flex}>· top {items.length}</Text>
        {canShare ? (
          <Pressable onPress={() => setCard(true)} style={{ width: 44, height: 44, margin: -13, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Compartilhar o top 3 no story">
            <Share2 size={17} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {items.map((it, i) => {
        const h = clampHeat(it.peak);
        return (
          <Pressable
            key={it.id}
            accessibilityRole="button"
            accessibilityLabel={`${MEDAL[i]} lugar: ${it.title}`}
            onPress={() => router.push({ pathname: '/event/[id]', params: { id: it.id } })}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
          >
            <Text style={[styles.pos, i === 0 && { color: colors.magentaInk }]}>{MEDAL[i]}</Text>
            <View style={styles.flex}>
              <Text numberOfLines={1} variant="bodyStrong">{it.title}</Text>
              <Text numberOfLines={1} tone="secondary" variant="caption">
                {[it.venueName, it.people ? `${it.people} check-ins` : null].filter(Boolean).join(' · ') || 'Movimentou a noite'}
              </Text>
            </View>
            {h ? (
              <View style={[styles.heat, { backgroundColor: heatScale[h].bg }]}>
                <Text style={[styles.heatText, { color: heatScale[h].fg }]}>{heatScale[h].label}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
      <Pressable onPress={() => router.push('/hall')} style={({ pressed }) => [styles.hall, pressed && { opacity: 0.7 }]} accessibilityRole="link">
        <Crown size={14} color={colors.textSecondary} />
        <Text variant="caption" tone="secondary" style={styles.flex}>Hall da Fama do ano</Text>
        <ChevronRight size={14} color={colors.textMuted} />
      </Pressable>
      {canShare ? (
        <ShareCardSheet visible={card} onClose={() => setCard(false)} filename="fomo-top3-da-noite.png"
          text="Top 3 da noite no FOMO" link={publicUrl('/feed')}
          make={() => renderRankingCard({
            nightTitle,
            items: items.map((it) => { const h = clampHeat(it.peak); return { title: it.title, venueName: it.venueName, people: it.people, heat: h ? heatScale[h].label : null }; }),
            site: publicUrl('/'),
          })} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, gap: 4, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
  pos: { width: 28, fontSize: 15, fontWeight: '800', color: colors.textSecondary },
  flex: { flex: 1, minWidth: 0 },
  hall: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: spacing.sm, marginTop: 2, minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  heat: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  heatText: { fontSize: 11, fontWeight: '700' },
});
