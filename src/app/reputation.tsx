import { router } from 'expo-router';
import { BadgeCheck, ChevronRight, Crown, Flame, Sparkles, Users } from 'lucide-react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { StatusPath } from '@/components/profile/StatusPath';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Screen, Text } from '@/components/ui';
import { LEVEL_REQUIREMENTS, LEVELS } from '@/config/levels';
import { colors, radius, spacing } from '@/theme';

const FACTORS = [
  ['Avaliações úteis', 'Quantas pessoas, de contas diferentes e confiáveis, marcaram suas avaliações como úteis.'],
  ['Consistência', 'Contribuições regulares ao longo do tempo, sem picos suspeitos.'],
  ['Histórico de moderação', 'Conteúdo removido por violar regras reduz a pontuação.'],
  ['Diversidade', 'Experiências em lugares e categorias diferentes.'],
  ['Presença confirmada', 'Check-ins validados (código do organizador, QR). Presença só declarada não conta.'],
] as const;

/** Tela de transparência — decisão V2: credibilidade explicada ao usuário. */
export default function ReputationScreen() {
  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <StatusPath />

      <PressableScale style={styles.hall} scaleTo={0.98} onPress={() => router.push('/retrospectiva')} accessibilityRole="link">
        <Sparkles size={22} color={colors.accentPink} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">Seu {new Date().getFullYear()} no rolê</Text>
          <Text tone="secondary" variant="caption">Noites, lugares, posts e sua posição no Hall. Com card para o story.</Text>
        </View>
        <ChevronRight size={18} color={colors.textMuted} />
      </PressableScale>

      <PressableScale style={styles.hall} scaleTo={0.98} onPress={() => router.push('/hall')} accessibilityRole="link">
        <Crown size={22} color={colors.accentPink} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">Hall da Fama</Text>
          <Text tone="secondary" variant="caption">Os 10 que mais fizeram a noite acontecer no ano. O top 3 fica para sempre no perfil.</Text>
        </View>
        <ChevronRight size={18} color={colors.textMuted} />
      </PressableScale>

      <Text tone="secondary">
        No FOMO, três sinais diferentes aparecem no seu perfil. Um não substitui o outro.
      </Text>

      <Signal icon={<Users size={20} color={colors.signal.popularity} />} title="Popularidade" body="Seguidores e curtidas. Mostra alcance — não qualidade." />
      <Signal icon={<Flame size={20} color={colors.signal.experience} />} title="Experiência" body="XP e nível, ganhos por contribuições legítimas. Cada ação tem limite por dia e ninguém ganha mais de 400 XP por semana: subir de nível exige tempo de rolê, não pressa." />
      <Signal icon={<BadgeCheck size={20} color={colors.signal.credibility} />} title="Credibilidade (0–100)" body="Calculada no servidor por regras documentadas. Não pode ser comprada e não usa número de seguidores nem curtidas." />

      <Text variant="headline" style={styles.h}>O que entra na credibilidade</Text>
      {FACTORS.map(([t, d]) => (
        <View key={t} style={styles.factor}>
          <Text variant="bodyStrong">{t}</Text>
          <Text tone="secondary">{d}</Text>
        </View>
      ))}

      <Text variant="headline" style={styles.h}>Níveis</Text>
      <Card style={styles.levels}>
        {LEVELS.map((l) => {
          const r = LEVEL_REQUIREMENTS[l.level];
          return (
            <View key={l.level} style={styles.levelBlock}>
              <View style={styles.level}>
                <View style={styles.levelNum}><Text variant="label">{l.level}</Text></View>
                <Text style={styles.flex}>{l.name}</Text>
                <Text variant="caption" tone="muted">{l.minXp.toLocaleString('pt-BR')} XP</Text>
              </View>
              {r ? (
                <Text variant="caption" tone="secondary" style={styles.req}>
                  + credibilidade {r.credibility} · {r.verifiedCheckins} check-ins confirmados · {r.reviews} avaliações · {r.posts} posts · {r.places} lugares{r.accountDays ? ` · ${r.accountDays >= 365 ? '1 ano' : `${r.accountDays} dias`} de conta` : ''}
                </Text>
              ) : null}
            </View>
          );
        })}
      </Card>
      <Text variant="caption" tone="muted">
        Quem sai umas duas noites por semana vira Saideiro em poucas semanas e Rato do Rolê em um ou dois meses. Lenda do FOMO é para poucos: leva anos.
        Chamar um amigo que começa a usar de verdade (primeiro check-in ou post) vale +40 XP. Valores configuráveis no servidor.
      </Text>
    </Screen>
  );
}

function Signal({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <Card style={styles.signal}>
      {icon}
      <View style={styles.flex}>
        <Text variant="bodyStrong">{title}</Text>
        <Text tone="secondary">{body}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.lg, gap: spacing.md },
  h: { marginTop: spacing.md },
  signal: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  factor: { gap: spacing.xxs },
  levels: { gap: spacing.md },
  levelBlock: { gap: 4 },
  req: { marginLeft: 28 + spacing.md },
  hall: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  level: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  levelNum: { width: 28, height: 28, borderRadius: radius.pill, backgroundColor: 'rgba(138,54,232,0.18)', alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
