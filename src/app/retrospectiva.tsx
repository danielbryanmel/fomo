import { router } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Appear } from '@/components/motion';
import { Button, Screen, Skeleton, StateView, Text } from '@/components/ui';
import { LEVELS } from '@/config/levels';
import { useAuth } from '@/features/auth/AuthProvider';
import { ShareCardSheet } from '@/features/share/ShareCardSheet';
import { renderYearCard, storyCardsSupported } from '@/features/share/storyCard';
import { useAsync } from '@/hooks/useAsync';
import { publicUrl } from '@/lib/external';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "Seu ano no rolê": os seus números do ano, com card para o story. */
export default function YearScreen() {
  const auth = useAuth();
  const year = useAsync(() => repositories.growth.myYear(), []);
  const [card, setCard] = useState(false);
  const y = year.data;
  const me = auth.profile?.username ?? 'voce';

  if (year.loading) return <Screen scroll edges={['bottom']} contentStyle={styles.content}><Skeleton height={420} rounded={radius.lg} /></Screen>;
  if (!y) return <Screen edges={['bottom']}><StateView title="Retrospectiva indisponível" description="Entre na sua conta para ver os seus números do ano." actionLabel="Voltar" onAction={() => router.back()} /></Screen>;

  const level = LEVELS.find((l) => l.level === y.level)?.name ?? '';
  const stats = [
    { value: String(y.nights), label: y.nights === 1 ? 'noite no rolê' : 'noites no rolê' },
    { value: String(y.places), label: y.places === 1 ? 'lugar diferente' : 'lugares diferentes' },
    { value: String(y.checkins), label: 'check-ins' },
    { value: String(y.posts), label: y.posts === 1 ? 'post' : 'posts' },
    { value: String(y.stories), label: 'stories' },
    { value: y.xp.toLocaleString('pt-BR'), label: 'XP no ano' },
  ];
  const badge = y.hallRank ? `${y.hallRank}º no Hall da Fama ${y.year}` : level ? `Nível ${y.level} · ${level}` : null;

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Appear>
        <Text variant="mono" tone="muted">retrospectiva</Text>
        <Text variant="display">Seu {y.year} no rolê</Text>
      </Appear>
      <View style={styles.grid}>
        {stats.map((s, i) => (
          <Appear key={s.label} index={i + 1} style={styles.cell}>
            <Text style={[styles.num, i === 0 && { color: colors.accentPink }]}>{s.value}</Text>
            <Text tone="secondary">{s.label}</Text>
          </Appear>
        ))}
      </View>
      {y.topPlace ? (
        <Appear index={7} style={styles.line}>
          <Text variant="mono" tone="muted">lugar do ano</Text>
          <Text variant="headline">{y.topPlace}</Text>
        </Appear>
      ) : null}
      {y.topMonth ? (
        <Appear index={8} style={styles.line}>
          <Text variant="mono" tone="muted">mês mais animado</Text>
          <Text variant="headline">{MONTHS[Number(y.topMonth) - 1]}</Text>
        </Appear>
      ) : null}
      {badge ? <Appear index={9}><Text variant="bodyStrong" style={{ color: colors.accentPink }}>{badge}</Text></Appear> : null}
      {y.checkins === 0 ? <Text tone="secondary">Ainda sem check-ins este ano. O próximo rolê já entra aqui.</Text> : null}

      {storyCardsSupported() ? (
        <>
          <Button label="Postar no story" icon={<Share2 size={18} color={colors.textOnAccent} />} fullWidth onPress={() => setCard(true)} />
          <ShareCardSheet visible={card} onClose={() => setCard(false)} filename={`fomo-${y.year}.png`} text={`Meu ${y.year} no FOMO`} link={publicUrl('/')}
            make={() => renderYearCard({ year: y.year, username: me, stats, topPlace: y.topPlace, badge, site: publicUrl('/') })} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.lg, gap: spacing.xl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  cell: { width: '47%', padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, gap: 4 },
  num: { fontSize: 44, lineHeight: 48, fontWeight: '900', color: colors.text },
  line: { gap: 4 },
});
