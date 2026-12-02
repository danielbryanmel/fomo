import { router, useLocalSearchParams } from 'expo-router';
import { Crown } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Avatar, Screen, Skeleton, StateView, Text } from '@/components/ui';
import { LEVELS } from '@/config/levels';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import type { HallEntry } from '@/repositories';
import { colors, radius, spacing } from '@/theme';

const FIRST_YEAR = 2026;

/**
 * Hall da Fama: quem mais fez o FOMO acontecer no ano (XP ganho no ano, só com credibilidade ≥ 50).
 * Não zera a fama: em 1º de janeiro o top 3 vira selo permanente no perfil.
 */
export default function HallScreen() {
  const { ano } = useLocalSearchParams<{ ano?: string }>();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(() => {
    const y = Number(ano);
    return y >= FIRST_YEAR && y <= thisYear ? y : thisYear;
  });
  const list = useAsync(() => repositories.growth.hallOfFame(year), [year]);
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i);
  const items = list.data ?? [];

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <View style={styles.hero}>
        <Crown size={28} color={colors.accentPink} />
        <Text variant="display">Hall da Fama {year}</Text>
        <Text tone="secondary">
          Quem mais fez a noite acontecer no ano: presença confirmada, avaliações e posts. Só entra quem tem credibilidade 50 ou mais.
          {year === thisYear ? ' Em 1º de janeiro, o top 3 ganha um selo que fica para sempre no perfil.' : ''}
        </Text>
      </View>

      {years.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.years}>
          {years.map((y) => (
            <PressableScale key={y} onPress={() => setYear(y)} style={[styles.year, y === year && styles.yearOn]} accessibilityRole="button" accessibilityState={{ selected: y === year }}>
              <Text style={[styles.yearText, y === year && { color: colors.background }]}>{y}</Text>
            </PressableScale>
          ))}
        </ScrollView>
      ) : null}

      {list.loading ? (
        <View style={styles.list}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={68} rounded={radius.lg} />)}</View>
      ) : list.error ? (
        <StateView tone="error" title="Não foi possível carregar" actionLabel="Tentar de novo" onAction={() => void list.refresh()} />
      ) : !items.length ? (
        <StateView title="O Hall ainda está vazio" description="Ninguém chegou à credibilidade 50 neste ano. Check-ins confirmados, avaliações úteis e constância levam até lá." />
      ) : (
        <View style={styles.list}>
          {items.map((it) => <Row key={it.id} it={it} />)}
        </View>
      )}
    </Screen>
  );
}

function Row({ it }: { it: HallEntry }) {
  const top = it.rank <= 3;
  const level = LEVELS.find((l) => l.level === it.level)?.name ?? '';
  return (
    <PressableScale scaleTo={0.98} onPress={() => router.push({ pathname: '/u/[username]', params: { username: it.username } })}
      accessibilityRole="link" accessibilityLabel={`${it.rank}º lugar, @${it.username}, ${level}, ${it.xp} XP no ano`}
      style={[styles.row, top && styles.rowTop]}>
      <Text style={[styles.rank, it.rank === 1 && { color: colors.accentPink }]}>{it.rank}</Text>
      <Avatar name={it.displayName} url={it.avatarUrl} seed={it.id} size={44} />
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>{it.displayName}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>@{it.username} · {level} · credibilidade {Math.round(it.credibility)}</Text>
      </View>
      <Text variant="mono" tone="secondary">{it.xp.toLocaleString('pt-BR')} XP</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.lg, gap: spacing.lg },
  hero: { gap: spacing.sm },
  years: { gap: spacing.sm },
  year: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.surface },
  yearOn: { backgroundColor: colors.text },
  yearText: { fontWeight: '700', color: colors.text },
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface },
  rowTop: { borderWidth: 1, borderColor: colors.accentPink },
  rank: { width: 26, fontSize: 20, fontWeight: '900', color: colors.textSecondary, textAlign: 'center' },
  flex: { flex: 1, minWidth: 0 },
});
