import { PressableScale } from '@/components/motion/PressableScale';
import { router } from 'expo-router';
import { DemoTag } from '@/components/ui/DemoTag';
import { Lock } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar, Text } from '@/components/ui';
import { formatCount } from '@/lib/format';
import { isFounder } from '@/config/beta';
import { colors, radius, spacing } from '@/theme';
import type { UserProfile } from '@/types/domain';

type Props = { profile: UserProfile; actions?: ReactNode };

/**
 * Cabeçalho do perfil (R6): quem é a pessoa. Foto, nome, @, selo de Fundador, bio e três números de mesmo peso.
 * Experiência e credibilidade continuam separadas (decisão V2), mas moram em ReputationSummary, no fim do perfil.
 */
export function ProfileHeader({ profile, actions }: Props) {
  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <Avatar name={profile.displayName} url={profile.avatarUrl} seed={profile.id} size={64} />
        <View style={styles.identity}>
          <View style={styles.nameRow}>
            <Text variant="title" numberOfLines={1} style={styles.shrink}>{profile.displayName}</Text>
            <DemoTag show={!!profile.isDemo} />
            {isFounder(profile) ? (
              <View style={styles.founder} accessibilityLabel="Fundador: entrou no FOMO na fase de testes">
                <Text variant="small" style={styles.founderText}>Fundador</Text>
              </View>
            ) : null}
            {profile.isPrivate ? <Lock size={16} color={colors.textMuted} accessibilityLabel="Perfil privado" /> : null}
          </View>
          <Text variant="mono" tone="muted">@{profile.username}</Text>
        </View>
      </View>

      {profile.bio ? <Text tone="secondary">{profile.bio}</Text> : null}

      {/* R6: identidade primeiro. Nível, XP, credibilidade e selos saíram daqui para uma linha discreta no fim
          (ReputationSummary). Números que sobram: rolês, seguidores, seguindo — todos com o mesmo peso. */}
      <View style={styles.tiles}>
        <Tile value={formatCount(profile.totalExperiences)} label="rolês" />
        <Tile value={formatCount(profile.followersCount)} label="seguidores"
          onPress={() => router.push({ pathname: '/connections/[username]', params: { username: profile.username, tab: 'followers' } })} />
        <Tile value={formatCount(profile.followingCount)} label="seguindo"
          onPress={() => router.push({ pathname: '/connections/[username]', params: { username: profile.username, tab: 'following' } })} />
      </View>

      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

function Tile({ value, label, onPress }: { value: string; label: string; onPress?: () => void }) {
  const body = (
    <>
      <Text variant="title">{value}</Text>
      <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.tileLabel}>{label}</Text>
    </>
  );
  return onPress ? (
    <PressableScale style={styles.tile} onPress={onPress} scaleTo={0.95} accessibilityRole="link" accessibilityLabel={`${value} ${label}. Ver lista`}>{body}</PressableScale>
  ) : (
    <View style={styles.tile} accessible accessibilityLabel={`${value} ${label}`}>{body}</View>
  );
}

const styles = StyleSheet.create({
  founder: { borderWidth: 1.5, borderColor: colors.liveInk, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  founderText: { fontWeight: '800', color: colors.liveInk },
  root: { gap: spacing.lg, paddingVertical: spacing.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  identity: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  tiles: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1, gap: 2, paddingVertical: spacing.xs },
  tileLabel: {},
  actions: { flexDirection: 'row', gap: spacing.sm },
});
