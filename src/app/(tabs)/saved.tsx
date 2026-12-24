import { Appear } from '@/components/motion';
import { Text } from '@/components/ui/Text';
import { GroupCard } from '@/components/group/GroupCard';
import { FomoSaveIcon } from '@/components/icons/FomoIcons';
import { router, useFocusEffect } from 'expo-router';
import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { PressableScale } from '@/components/motion/PressableScale';
import { useSavedVenues } from '@/features/saved/savedVenues';
import { VENUE_KIND } from '@/features/venues/labels';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { EventCard, EventCardSkeleton } from '@/components/event/EventCard';
import { PostCard, PostCardSkeleton } from '@/components/post/PostCard';
import { Screen, ScreenHeader, TextTabs, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import { colors, radius, spacing, TAB_BAR_SPACE } from '@/theme';
import type { PostView } from '@/types/domain';

type Tab = 'venues' | 'events' | 'posts';

export default function SavedScreen() {
  const venues = useSavedVenues();
  // R4: com o recurso disponível, "Lugares" é a primeira aba (o lugar é a entidade central)
  const [tab, setTab] = useState<Tab>('events');
  const [touched, setTouched] = useState(false);
  const active: Tab = !touched && venues.available ? 'venues' : tab;
  const events = useAsync(() => repositories.events.listSaved(), []);
  const posts = useAsync(() => repositories.posts.listSaved(), []);
  const groups = useAsync(() => repositories.groups.mine(), []);

  // recarrega ao voltar para a aba (itens salvos em outras telas)
  useFocusEffect(
    useCallback(() => {
      void events.refresh();
      void posts.refresh();
      void groups.refresh();
      void venues.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const update = (p: PostView) =>
    posts.setData((list) => (p.savedByMe ? list?.map((x) => (x.id === p.id ? p : x)) : list?.filter((x) => x.id !== p.id)));

  const current = active === 'events' ? events : posts;
  const empty = active !== 'venues' && !current.loading && (current.data ?? []).length === 0;
  const tabs = [
    ...(venues.available ? [{ key: 'venues' as Tab, label: `Lugares${venues.list.length ? ` · ${venues.list.length}` : ''}` }] : []),
    { key: 'events' as Tab, label: `Rolês salvos${events.data?.length ? ` · ${events.data.length}` : ''}` },
    { key: 'posts' as Tab, label: 'Publicações' },
  ];

  return (
    <Screen bleed>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={current.refreshing} onRefresh={current.refresh} tintColor={colors.accentPink} />}
      >
        <ScreenHeader title="Quero ir" subtitle="Lugares e rolês que você guardou. Só você vê." />
        {(groups.data ?? []).length ? (
          <View style={styles.groups}>
            <Text variant="section">Convites e grupos</Text>
            {groups.data!.map((g, i) => (
              <Appear key={g.id} index={i}>
                <GroupCard group={g} onChange={(ng) => { groups.setData((l) => l?.map((x) => (x.id === ng.id ? ng : x))); void events.refresh(); }} />
              </Appear>
            ))}
          </View>
        ) : null}
        <TextTabs tabs={tabs} value={active} onChange={(t) => { setTouched(true); setTab(t); }} />
        <View style={styles.list}>
          {active === 'venues' ? (
            venues.list.length ? venues.list.map((v, i) => (
              <Appear key={v.id} index={i}>
                <PressableScale onPress={() => router.push({ pathname: '/venue/[id]', params: { id: v.id } })} scaleTo={0.98} style={styles.venue}
                  accessibilityRole="button" accessibilityLabel={`${v.name}, ${VENUE_KIND[v.kind]}${v.neighborhood ? `, ${v.neighborhood}` : ''}`} dataSet={{ focusring: '1' }}>
                  <View style={styles.tile}><CategoryGlyph kind={v.kind} size={18} color={colors.text} decorative /></View>
                  <View style={styles.flex}>
                    <Text variant="bodyStrong" numberOfLines={1}>{v.name}</Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>{[VENUE_KIND[v.kind], v.neighborhood].filter(Boolean).join(' · ')}</Text>
                  </View>
                </PressableScale>
              </Appear>
            )) : (
              <StateView icon={<FomoSaveIcon size={28} color={colors.textSecondary} />} title="Nenhum lugar salvo"
                description="No mapa, toque num lugar e no marcador de salvar. Seus lugares ficam aqui — só você vê." />
            )
          ) : null}
          {active !== 'venues' && current.loading && !current.data ? (active === 'events' ? <EventCardSkeleton /> : <PostCardSkeleton />) : null}
          {active !== 'venues' && current.error ? (
            <StateView tone="error" title="Não foi possível carregar" actionLabel="Tentar de novo" onAction={current.refresh} />
          ) : null}
          {empty ? (
            <StateView
              icon={<FomoSaveIcon size={28} color={colors.textSecondary} />}
              title={active === 'events' ? 'Nenhum evento salvo' : 'Nenhuma publicação salva'}
              description="Toque no ícone de salvar para guardar e encontrar depois."
            />
          ) : null}
          {active === 'events' && events.data?.map((e, i) => <Appear key={e.id} index={i}><EventCard event={e} /></Appear>)}
          {active === 'posts' && posts.data?.map((p, i) => <Appear key={p.id} index={i}><PostCard post={p} onChange={update} /></Appear>)}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  groups: { gap: spacing.md, marginBottom: spacing.sm },
  content: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_SPACE + spacing.xl, flexGrow: 1 },
  list: { gap: spacing.md, paddingTop: spacing.lg, flexGrow: 1 },
  venue: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
  tile: { width: 36, height: 36, borderRadius: radius.chip, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
});
