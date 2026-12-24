import { Copy, Share2, Smartphone } from 'lucide-react-native';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, ProgressBar, Screen, Text, useToast } from '@/components/ui';
import { FOUNDER_UNTIL } from '@/config/beta';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import { publicUrl, shareContent } from '@/lib/external';
import { colors, radius, spacing } from '@/theme';

const until = new Date(FOUNDER_UNTIL).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });

/** Chamar amigos para a fase de testes: mensagem pronta, com o passo a passo do iPhone. */
export default function InviteFriendsScreen() {
  const auth = useAuth();
  const toast = useToast();
  const me = auth.profile?.username;
  const link = publicUrl(me ? `/?ref=${me}` : '/');
  const message =
    `Tô testando o FOMO, um app que mostra onde a noite tá bombando agora em SP (lotação, fila e vibe contadas por quem tá lá).${me ? ` Me acha lá: @${me}.` : ''}\n\n` +
    `Entra pelo link: ${link}\n\n` +
    `No iPhone: abre no Safari › Compartilhar › "Adicionar à Tela de Início" e abre pelo ícone. Sem isso o iPhone não deixa chegar notificação.\n` +
    `No Android: abre no Chrome › menu ⋮ › "Instalar app".\n\n` +
    `Quem entrar até ${until} ganha o selo de Fundador no perfil.`;
  const stats = useAsync(() => repositories.growth.inviteStats().catch(() => null), []);
  const tip = 'Quando alguém entrar pelo seu link e fizer o primeiro check-in ou post, você ganha +40 XP.';

  async function copy() {
    try {
      if (Platform.OS === 'web' && navigator.clipboard) {
        await navigator.clipboard.writeText(message);
        toast('Mensagem copiada. Cola no WhatsApp.', 'success');
        return;
      }
    } catch {
      /* cai no compartilhar */
    }
    await shareContent('Convite do FOMO', message);
  }

  return (
    <Screen bleed edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.pad}>
        <Text variant="title">Chame a galera para testar</Text>
        <Text tone="secondary">O FOMO fica melhor com mais gente contando como está o rolê. Quem entrar até {until} ganha o selo de Fundador.</Text>
        <Text variant="caption" tone="secondary">{tip}</Text>

        {stats.data ? (
          <View style={styles.stats} accessible accessibilityLabel={`${stats.data.joined} entraram pelo seu convite, ${stats.data.active} já usam. Com ${stats.data.goal} ativos você vira Embaixador.`}>
            <View style={styles.statsTop}>
              <Text variant="title">{stats.data.active}<Text tone="muted"> / {stats.data.goal}</Text></Text>
              <Text tone="secondary" style={styles.flex}>
                {stats.data.active >= stats.data.goal ? 'Você é Embaixador do FOMO. O selo está no seu perfil.' : `amigos ativos para o selo de Embaixador${stats.data.joined > stats.data.active ? ` · ${stats.data.joined - stats.data.active} entraram e ainda não fizeram o 1º check-in` : ''}`}
              </Text>
            </View>
            <ProgressBar value={Math.min(1, stats.data.active / stats.data.goal)} height={5} accessibilityLabel={`Amigos ativos: ${stats.data.active} de ${stats.data.goal}`} />
          </View>
        ) : null}

        <View style={styles.msg}>
          <Text style={styles.msgText}>{message}</Text>
        </View>

        <Button label="Compartilhar convite" icon={<Share2 size={18} color={colors.textOnAccent} />} fullWidth onPress={() => void shareContent('Convite do FOMO', message)} />
        <Button label="Copiar mensagem" variant="secondary" icon={<Copy size={18} color={colors.text} />} fullWidth onPress={() => void copy()} />

        <View style={styles.tip}>
          <Smartphone size={20} color={colors.textSecondary} />
          <View style={styles.flex}>
            <Text variant="bodyStrong">Por que adicionar à Tela de Início?</Text>
            <Text tone="secondary">No iPhone, o navegador só entrega notificações para sites instalados como app. Instalado, o FOMO abre em tela cheia e avisa quando o rolê dos amigos começa.</Text>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.md, maxWidth: 640, width: '100%', alignSelf: 'center' },
  msg: { padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  msgText: { color: colors.text, fontSize: 15, lineHeight: 22 },
  tip: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  flex: { flex: 1, gap: 4 },
  stats: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accentPink },
  statsTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
