import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Card, ProgressBar, Skeleton, Text } from '@/components/ui';
import { LEVELS } from '@/config/levels';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';

const ROWS = [
  ['xp', 'XP', ''],
  ['credibility', 'Credibilidade', ''],
  ['verifiedCheckins', 'Check-ins confirmados', ''],
  ['reviews', 'Avaliações', ''],
  ['posts', 'Posts', ''],
  ['places', 'Lugares diferentes', ''],
  ['accountDays', 'Dias de FOMO', ''],
] as const;

/** "Rumo ao próximo nível": cada requisito com o seu número real. Tudo vem do servidor. */
export function StatusPath() {
  const st = useAsync(() => repositories.growth.myStatus().catch(() => null), []);
  if (st.loading) return <Skeleton height={260} rounded={radius.lg} />;
  const s = st.data;
  if (!s) return null;
  const current = LEVELS.find((l) => l.level === s.level);
  if (!s.nextLevel) {
    return (
      <Card style={styles.card}>
        <Text variant="mono" tone="muted">seu status</Text>
        <Text variant="display">{current?.name}</Text>
        <Text tone="secondary">Você chegou ao topo. Pouquíssimas pessoas estão aqui.</Text>
      </Card>
    );
  }
  const next = LEVELS.find((l) => l.level === s.nextLevel);
  const have = { ...s.counts, xp: s.xp } as Record<string, number>;
  const need = s.need as unknown as Record<string, number>;
  const rows = ROWS.filter(([k]) => (need[k] ?? 0) > 0);
  const missing = rows.filter(([k]) => (have[k] ?? 0) < (need[k] ?? 0)).length;
  return (
    <Card style={styles.card}>
      <Text variant="mono" tone="muted">nível {s.level} · {current?.name}</Text>
      <Text variant="headline">Rumo a {next?.name}</Text>
      <Text tone="secondary">
        {missing === 0 ? 'Tudo certo: o próximo nível chega na próxima atualização (toda madrugada).' : `Falta${missing > 1 ? 'm' : ''} ${missing} ${missing > 1 ? 'itens' : 'item'}. Só XP não basta: o FOMO quer ver presença real e credibilidade.`}
      </Text>
      {rows.map(([k, label]) => {
        const h = Math.floor(have[k] ?? 0), n = need[k] ?? 0, done = h >= n;
        return (
          <View key={k} style={styles.row} accessible accessibilityLabel={`${label}: ${h} de ${n}${done ? ', concluído' : ''}`}>
            <View style={styles.rowTop}>
              <Text variant="bodyStrong" style={styles.flex}>{label}</Text>
              {done ? <Check size={16} color={colors.signal.credibility} /> : null}
              <Text variant="mono" tone={done ? 'secondary' : 'muted'}>{h.toLocaleString('pt-BR')} / {n.toLocaleString('pt-BR')}</Text>
            </View>
            <ProgressBar value={Math.min(1, n ? h / n : 1)} height={4} accessibilityLabel={label} />
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { gap: 6 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
