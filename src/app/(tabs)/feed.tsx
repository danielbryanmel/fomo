import { router, useLocalSearchParams } from 'expo-router';
import { IconButton } from '@/components/ui/IconButton';
import { MessageCircleMore, UserSearch } from 'lucide-react-native';
import { Newspaper, UserPlus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { postCreated } from '@/lib/bus';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { PostCard, PostCardSkeleton } from '@/components/post/PostCard';
import { NightRanking } from '@/components/feed/NightRanking';
import { YearPromo } from '@/components/feed/YearPromo';
import { FeedNow } from '@/features/feed/FeedNow';
import { SuggestionsStrip } from '@/components/profile/Suggestions';
import { StoriesTray } from '@/components/story/StoriesTray';
import { NotificationBell, Screen, ScreenHeader, StateView, TextTabs } from '@/components/ui';
import { Appear } from '@/components/motion';
import { usePaginated } from '@/hooks/usePaginated';
import { repositories } from '@/repositories';
import { colors, spacing, TAB_BAR_SPACE } from '@/theme';
import type { FeedTab, PostView } from '@/types/domain';

const TABS: { key: FeedTab; label: string }[] = [
  { key: 'for_you', label: 'Para você' },
  { key: 'following', label: 'Seguindo' },
];

/** Feed misto (decisão V2). Ordenação "Para você" explicável — ver docs/DATA_MODEL.md. */
export default function FeedScreen() {
  const params = useLocalSearchParams<{ tab?: FeedTab }>();
  const [tab, setTab] = useState<FeedTab>(params.tab === 'following' ? 'following' : 'for_you');
  useEffect(() => {
    if (params.tab === 'following' || params.tab === 'for_you') setTab(params.tab);
  }, [params.tab]);
  const feed = usePaginated((cursor) => repositories.posts.feed(tab, cursor), [tab]);

  // app aberto há muito tempo (PWA fica vivo em segundo plano): as fotos usam links que vencem em 6 h.
  // Ao voltar para o app depois de 5 h, recarrega o feed sozinho para não aparecer foto quebrada.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let loadedAt = Date.now();
    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - loadedAt > 5 * 60 * 60_000) {
        loadedAt = Date.now();
        void feed.refresh();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // post recém-publicado aparece no topo sem recarregar
  useEffect(() => postCreated.on((p) => feed.setItems((list) => [p, ...list.filter((x) => x.id !== p.id)])), [feed.setItems]);

  const update = (p: PostView) => feed.setItems((list) => list.map((x) => (x.id === p.id ? p : x)));
  const removed = (id: string) => feed.setItems((list) => list.filter((x) => x.id !== id));

  return (
    <Screen bleed>
      <FlatList
        data={feed.items}
        keyExtractor={(p) => p.id}
        renderItem={({ item, index }) => (
          <Appear index={index < 6 ? index : 0} kind={index < 6 ? 'up' : 'fade'}>
            <PostCard post={item} onChange={update} onRemoved={removed} />
          </Appear>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <ScreenHeader
              title="Feed"
              trailing={
                <View style={styles.headerBtns}>
                  <IconButton variant="glass" label="Buscar pessoas" icon={<UserSearch size={19} color={colors.text} />} onPress={() => router.push('/people')} />
                  <IconButton variant="glass" label="Mensagens" icon={<MessageCircleMore size={19} color={colors.text} />} onPress={() => router.push('/messages')} />
                  <NotificationBell />
                </View>
              }
            />
            {/* R5: o que está acontecendo agora vem primeiro; ranking, retrospectiva e sugestões vão para o fim */}
            <FeedNow />
            <StoriesTray />
            <TextTabs tabs={TABS} value={tab} onChange={setTab} />
          </View>
        }
        onEndReached={feed.loadMore}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={feed.refreshing} onRefresh={feed.refresh} tintColor={colors.accentPink} />}
        ListEmptyComponent={
          feed.loading ? (
            <View style={styles.gap}>
              <PostCardSkeleton />
              <PostCardSkeleton />
              <PostCardSkeleton />
            </View>
          ) : feed.error ? (
            <StateView tone="error" title="Não foi possível carregar o feed" description="Verifique sua conexão e tente de novo." actionLabel="Tentar de novo" onAction={feed.retry} />
          ) : tab === 'following' ? (
            <StateView
              icon={<UserPlus size={26} color={colors.textSecondary} />}
              title="Siga pessoas para ver os rolês delas"
              description="Publicações de quem você segue aparecem aqui, das mais recentes para as mais antigas."
              actionLabel="Descobrir pessoas"
              onAction={() => setTab('for_you')}
            />
          ) : (
            <StateView
              icon={<Newspaper size={26} color={colors.textSecondary} />}
              title="Nada por aqui ainda"
              description="Seja a primeira pessoa a contar um rolê."
              actionLabel="Publicar"
              onAction={() => router.push('/publish')}
            />
          )
        }
        ListFooterComponent={
          <View style={styles.extras}>
            {feed.loadingMore ? <ActivityIndicator color={colors.accentPink} style={styles.footer} /> : null}
            {/* secundário: descoberta de pessoas e destaques (somem sozinhos quando não há dado) */}
            <SuggestionsStrip />
            <NightRanking />
            {new Date().getMonth() === 11 ? <YearPromo /> : null}
          </View>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerBtns: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_SPACE + spacing.xl },
  header: { gap: spacing.sm, marginBottom: spacing.md },
  tabs: { flexDirection: 'row', gap: spacing.sm },
  gap: { gap: spacing.md },
  footer: { marginVertical: spacing.lg },
  extras: { gap: spacing.lg, marginTop: spacing.xl },
});
