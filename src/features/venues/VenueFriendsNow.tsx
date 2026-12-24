import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar, Button, Text, useToast } from '@/components/ui';
import { repositories } from '@/repositories';
import { colors, spacing } from '@/theme';
import type { VenueFriendsNow as Data } from '@/types/domain';

const since = (m: number) => (m < 60 ? `há ${Math.max(1, m)} min` : `há ${Math.floor(m / 60)} h${m % 60 >= 10 ? ` ${m % 60} min` : ''}`);
const VIS: Record<string, string> = { private: 'anônimo', friends: 'amigos veem', followers: 'seguidores veem', public: 'todos veem' };

/**
 * "Amigos lá agora" (1.1). Mostra só amigos mútuos com check-in visível (o servidor decide); os demais só como número,
 * e só a partir de 3. Presença vale 3 h ou até a pessoa tocar "Saí". Sem localização exata, nunca.
 */
export function VenueFriendsNow({ data, onChanged }: { data: Data; onChanged: () => void }) {
  const toast = useToast();
  const [leaving, setLeaving] = useState(false);
  const { friends, othersCount, me } = data;

  async function leave() {
    if (leaving) return;
    setLeaving(true);
    try {
      await repositories.venues.leave(data.venueId);
      toast('Pronto: você não aparece mais aqui', 'success');
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível agora.', 'error');
    } finally {
      setLeaving(false);
    }
  }

  const summary = friends.length === 0
    ? 'Nenhum amigo seu fez check-in aqui agora.'
    : friends.length === 1 ? `${friends[0]!.displayName ?? friends[0]!.username} está aqui` : `${friends.length} amigos estão aqui`;

  return (
    <View style={styles.box} accessible={false}>
      <Text variant="mono" tone="muted">amigos lá agora</Text>
      <Text tone={friends.length ? undefined : 'secondary'}>{summary}</Text>
      {friends.length ? (
        <View style={styles.list}>
          {friends.slice(0, 8).map((f) => (
            <Pressable key={f.id} onPress={() => router.push({ pathname: '/u/[username]', params: { username: f.username } })}
              style={styles.friend} accessibilityRole="link" accessibilityLabel={`${f.displayName ?? f.username}, chegou ${since(f.sinceMin)}`}>
              <Avatar name={f.displayName ?? f.username} url={f.avatarUrl} size={36} seed={f.id} />
              <Text variant="caption" numberOfLines={1} style={styles.name}>{f.displayName?.split(' ')[0] ?? f.username}</Text>
              <Text variant="caption" tone="muted">{since(f.sinceMin)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {othersCount ? <Text variant="caption" tone="secondary">+ {othersCount} pessoas com check-in aqui</Text> : null}
      {me ? (
        <View style={styles.me}>
          <Text variant="caption" tone="secondary" style={{ flex: 1 }}>Você está aqui {since(me.sinceMin)} · {VIS[me.visibility]}</Text>
          <Button label="Saí" variant="ghost" onPress={leave} loading={leaving} />
        </View>
      ) : null}
      <Text variant="caption" tone="muted">Só aparecem amigos que deixaram o check-in visível. Some depois de 3 h ou quando a pessoa sai.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingVertical: spacing.xs },
  friend: { alignItems: 'center', width: 64, gap: 2 },
  name: { maxWidth: 64 },
  me: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
