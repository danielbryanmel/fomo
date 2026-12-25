import { router } from 'expo-router';
import { ChevronRight, Crown, Search, UserSearch, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Appear } from '@/components/motion';
import { PersonRow } from '@/components/profile/PersonRow';
import { FollowButton } from '@/components/profile/Suggestions';
import { useAsync } from '@/hooks/useAsync';
import { Screen, StateView, Text } from '@/components/ui';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';
import type { UserProfile } from '@/types/domain';

/** Buscar pessoas por @ ou nome. Perfis privados aparecem (nome, @, nível), conteúdo não. */
export default function PeopleScreen() {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<UserProfile[] | null>(null);
  const suggestions = useAsync(() => repositories.profiles.suggestions(30).catch(() => []), []);
  const hall = useAsync(() => repositories.growth.hallShowcase().catch(() => []), []);

  useEffect(() => {
    const term = q.trim();
    if (term.replace(/^@/, '').length < 2) {
      setResults(null);
      return;
    }
    let alive = true;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await repositories.profiles.search(term);
        if (alive) setResults(r);
      } catch {
        if (alive) setResults([]);
      } finally {
        if (alive) setBusy(false);
      }
    }, 280);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <Screen edges={['bottom']}>
      <View style={styles.search}>
        <Search size={18} color={colors.textMuted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Buscar por @ ou nome"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
          accessibilityLabel="Buscar pessoas"
        />
        {busy ? <ActivityIndicator size="small" color={colors.textMuted} /> : q ? (
          <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Limpar busca"><X size={18} color={colors.textMuted} /></Pressable>
        ) : null}
      </View>

      {results === null && suggestions.data?.length ? (
        <FlatList
          data={suggestions.data}
          keyExtractor={(s) => s.profile.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item, index }) => (
            <Appear index={index < 8 ? index : 0}>
              <PersonRow person={item.profile} subtitle={item.reason} right={<FollowButton userId={item.profile.id} />} />
            </Appear>
          )}
          ListHeaderComponent={
            <View style={{ gap: spacing.sm }}>
              {hall.data?.length ? (
                <Pressable onPress={() => router.push('/hall')} style={styles.hall} accessibilityRole="link" accessibilityLabel="Destaques do Hall da Fama">
                  <View style={styles.hallHead}>
                    <Crown size={16} color={colors.accentPink} />
                    <Text variant="bodyStrong" style={{ flex: 1 }}>Destaques do Hall da Fama</Text>
                    <ChevronRight size={16} color={colors.textMuted} />
                  </View>
                  <View style={styles.hallRow}>
                    {hall.data.map((h) => (
                      <Pressable key={h.id} style={styles.hallItem} onPress={() => router.push({ pathname: '/u/[username]', params: { username: h.username } })} accessibilityRole="link" accessibilityLabel={`${h.rank}º, @${h.username}`}>
                        <View style={[styles.hallRing, h.rank === 1 && { borderColor: colors.accentPink }]}>
                          <Avatar name={h.displayName} url={h.avatarUrl} seed={h.id} size={52} />
                        </View>
                        <Text variant="caption" numberOfLines={1}>{h.rank}º @{h.username}</Text>
                      </Pressable>
                    ))}
                  </View>
                </Pressable>
              ) : null}
              <Text variant="mono" tone="muted" style={styles.count}>sugestões para você</Text>
            </View>
          }
        />
      ) : results === null ? (
        <StateView icon={<UserSearch size={26} color={colors.textSecondary} />} title="Encontre a galera" description="Digite pelo menos 2 letras do @ ou do nome." />
      ) : results.length === 0 && !busy ? (
        <StateView title="Ninguém encontrado" description={`Nenhum perfil com “${q.trim()}”.`} />
      ) : (
        <FlatList
          data={results}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item, index }) => (
            <Appear index={index}>
              <PersonRow person={item} subtitle={`${item.followersCount} seguidores`} />
            </Appear>
          )}
          ListHeaderComponent={<Text variant="mono" tone="muted" style={styles.count}>{results.length} {results.length === 1 ? 'pessoa' : 'pessoas'}</Text>}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hall: { marginTop: spacing.md, padding: spacing.md, gap: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  hallHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hallRow: { flexDirection: 'row', justifyContent: 'space-around' },
  hallItem: { alignItems: 'center', gap: 6, maxWidth: 100 },
  hallRing: { borderRadius: 32, borderWidth: 2, borderColor: colors.border, padding: 2 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, minHeight: 48,
    borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginVertical: spacing.md,
  },
  input: { flex: 1, color: colors.text, fontSize: 16, outlineStyle: 'none' as never, paddingVertical: spacing.sm, minHeight: 44 },
  count: { marginBottom: spacing.sm },
});
