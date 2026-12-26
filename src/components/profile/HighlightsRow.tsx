import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Archive, Plus } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { PressableScale } from '@/components/motion';
import { ActionSheet, Text, useToast } from '@/components/ui';
import { highlightsChanged } from '@/features/highlights';
import { storyCache } from '@/features/stories';
import { repositories } from '@/repositories';
import { colors, spacing } from '@/theme';
import type { Highlight, UserProfile } from '@/types/domain';

const SIZE = 64;

/** Destaques no perfil: círculos com capa e nome. No seu perfil, "Novo" e "Memórias" vêm primeiro. */
export function HighlightsRow({ profile, isMe }: { profile: UserProfile; isMe: boolean }) {
  const toast = useToast();
  const [items, setItems] = useState<Highlight[]>([]);
  const [menu, setMenu] = useState<Highlight | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await repositories.stories.highlights(profile.id));
    } catch {
      /* sem destaques: a fileira some */
    }
  }, [profile.id]);
  useEffect(() => {
    void load();
    return highlightsChanged.on(() => void load());
  }, [load]);

  function play(h: Highlight) {
    const key = storyCache.play(`hl-${h.id}`, { author: profile, stories: h.stories, hasUnseen: false, latestAt: h.stories.at(-1)?.createdAt ?? '' });
    router.push({ pathname: '/story/[id]', params: { id: key } });
  }
  async function remove(h: Highlight) {
    setItems((l) => l.filter((x) => x.id !== h.id));
    try {
      await repositories.stories.deleteHighlight(h.id);
      toast('Destaque apagado. Os stories continuam nas suas Memórias.', 'success');
    } catch {
      void load();
      toast('Não foi possível apagar.', 'error');
    }
  }

  if (!isMe && !items.length) return null;

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {isMe ? (
          <>
            <Bubble label="Novo" onPress={() => router.push({ pathname: '/memories', params: { select: '1' } })}>
              <View style={[styles.ring, styles.dashed]}><Plus size={24} color={colors.text} /></View>
            </Bubble>
            <Bubble label="Memórias" onPress={() => router.push('/memories')}>
              <View style={[styles.ring, styles.plain]}><Archive size={22} color={colors.textSecondary} /></View>
            </Bubble>
          </>
        ) : null}
        {items.map((h) => (
          <Bubble key={h.id} label={h.title} onPress={() => play(h)} onLongPress={isMe ? () => setMenu(h) : undefined}>
            <View style={styles.ring}>
              {h.cover ? <Image accessibilityLabel="" source={h.cover} style={styles.cover} contentFit="cover" /> : <View style={[styles.cover, styles.plain]} />}
            </View>
          </Bubble>
        ))}
      </ScrollView>
      <ActionSheet
        visible={!!menu}
        title={menu?.title}
        onClose={() => setMenu(null)}
        actions={menu ? [
          { label: 'Editar destaque', onPress: () => { const h = menu; setMenu(null); router.push({ pathname: '/memories', params: { highlight: h.id } }); } },
          { label: 'Apagar destaque', destructive: true, onPress: () => { const h = menu; setMenu(null); void remove(h); } },
        ] : []}
      />
    </>
  );
}

function Bubble({ label, children, onPress, onLongPress }: { label: string; children: React.ReactNode; onPress: () => void; onLongPress?: () => void }) {
  return (
    <PressableScale onPress={onPress} onLongPress={onLongPress} scaleTo={0.94} style={styles.item} accessibilityRole="button"
      accessibilityLabel={label} accessibilityHint={onLongPress ? 'Segure para editar ou apagar' : undefined}>
      {children}
      <Text variant="caption" numberOfLines={1} style={styles.label}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.md, paddingVertical: spacing.xs, paddingHorizontal: 2 },
  item: { width: SIZE + 8, alignItems: 'center', gap: 6 },
  ring: { width: SIZE + 6, height: SIZE + 6, borderRadius: (SIZE + 6) / 2, borderWidth: 1.5, borderColor: colors.borderStrong, padding: 3, alignItems: 'center', justifyContent: 'center' },
  cover: { width: SIZE - 2, height: SIZE - 2, borderRadius: (SIZE - 2) / 2, backgroundColor: colors.surfaceRaised },
  dashed: { borderStyle: 'dashed', borderColor: colors.textMuted },
  plain: { backgroundColor: colors.surface },
  label: { color: colors.text, maxWidth: SIZE + 8, textAlign: 'center' },
});
