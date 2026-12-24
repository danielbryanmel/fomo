import { useAppSize } from '@/components/web/WebFrame';
import { Appear } from '@/components/motion';
import BottomSheet, { BottomSheetFlatList, type BottomSheetFlatListMethods } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { CalendarDays, ChevronDown, LocateFixed, Search, SearchX, SlidersHorizontal, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FomoLockup } from '@/components/brand/FomoLockup';
import { LiveEventRow } from '@/components/live/LiveEventRow';
import { LiveVenueRow } from '@/components/live/LiveVenueRow';
import { ExploreMap, type ExploreMapHandle } from '@/components/map/ExploreMap';
import { Button, Chip, IconButton, LiveDot, StateView, Text } from '@/components/ui';
import { activeFilterCount, FilterSheet } from '@/features/explore/FilterSheet';
import { PlacePicker } from '@/features/explore/PlacePicker';
import { useExploreMap } from '@/features/explore/useExploreMap';
import { useLiveVenues, type LiveVenueItem } from '@/features/explore/useLiveVenues';
import { VenuePeekCard } from '@/features/venues/VenuePeekCard';
import { NearbyCheckinCard } from '@/features/places/NearbyCheckinCard';
import { useLocation } from '@/features/location/useLocation';
import { useBasePlaces } from '@/features/map/useBasePlaces';
import { BasePeekCard } from '@/features/map/BasePeekCard';
import { useAsync } from '@/hooks/useAsync';
import { DEFAULT_REGION, regionAround } from '@/lib/geo';
import { repositories } from '@/repositories';
import { colors, hitTarget, radius, spacing, TAB_BAR_SPACE, typography } from '@/theme';
import type { MapEvent } from '@/types/domain';

const SNAPS = ['22%', '50%', '86%'];
const SNAP_RATIO = [0.22, 0.5, 0.86];

/** Linhas da folha "Agora": lugares (ao vivo primeiro), divisória dos sem relato e, se ligados, os rolês. */
type Row =
  | { type: 'venue'; key: string; item: LiveVenueItem }
  | { type: 'divider'; key: string; label: string; hint?: string }
  | { type: 'event'; key: string; event: MapEvent };

export default function ExploreScreen() {
  const insets = useSafeAreaInsets();
  const { height } = useAppSize();
  const mapRef = useRef<ExploreMapHandle>(null);
  const sheetRef = useRef<BottomSheet>(null);
  const listRef = useRef<BottomSheetFlatListMethods>(null);

  const location = useLocation();
  const initialRegion = useMemo(
    () => (location.neighborhood ? regionAround(location.neighborhood.center) : DEFAULT_REGION),
    // região inicial só é lida uma vez
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [showEvents, setShowEvents] = useState(false);
  const explore = useExploreMap(initialRegion, location.origin, showEvents);
  const [chip, setChip] = useState<string | null>(null);
  const tags = useAsync(() => repositories.venues.tags(), []);
  const live = useLiveVenues(explore.region, location.origin, chip, explore.query);
  const [venueId, setVenueId] = useState<string | null>(null);
  const base = useBasePlaces();
  const [baseId, setBaseId] = useState<string | null>(null);
  const basePick = baseId ? base.places.find((p) => p.id === baseId) ?? null : null;
  const selectedVenue = live.items.find((i) => i.v.id === venueId) ?? null;
  useEffect(() => { repositories.analytics.log('map_opened'); }, []);
  const neighborhoods = useAsync(() => repositories.events.listNeighborhoods(), []);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);

  // debounce da busca (lugares por nome ou bairro, sem depender de acento — regra no servidor)
  useEffect(() => {
    const t = setTimeout(() => explore.setQuery(searchInput), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);
  const lastLogged = useRef('');
  useEffect(() => {
    const q = explore.query.trim();
    if (!q || live.loading || lastLogged.current === q) return;
    lastLogged.current = q;
    repositories.analytics.log('search', { query_len: q.length, results: live.items.length, chip: chip ?? 'tudo' });
  }, [explore.query, live.loading, live.items.length, chip]);

  const topOverlayH = insets.top + 112;
  const barSpace = TAB_BAR_SPACE - spacing.md + Math.max(insets.bottom - spacing.md, 0);
  const sheetH = (height - barSpace) * (SNAP_RATIO[sheetIndex] ?? 0.22) + barSpace;

  // rolês com fundador presente (anel no pino); atualiza a cada 2 min
  const [founderIds, setFounderIds] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let alive = true;
    const load = () => repositories.growth.founderSpots().then((ids) => alive && setFounderIds(new Set(ids))).catch(() => {});
    void load();
    const t = setInterval(load, 120_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const selected = explore.events.find((e) => e.id === selectedId) ?? null;
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const withLive = live.items.filter((i) => i.view.freshness !== 'none');
    const without = live.items.filter((i) => i.view.freshness === 'none');
    for (const item of withLive) out.push({ type: 'venue', key: item.v.id, item });
    if (without.length) {
      out.push({ type: 'divider', key: 'd-none', label: 'Sem relato agora', hint: 'Chegou num desses? Toque e conte como está.' });
      for (const item of without) out.push({ type: 'venue', key: item.v.id, item });
    }
    if (showEvents && explore.events.length) {
      out.push({ type: 'divider', key: 'd-ev', label: 'Rolês marcados' });
      const evs = selected ? [selected, ...explore.events.filter((e) => e.id !== selected.id)] : explore.events;
      for (const event of evs) out.push({ type: 'event', key: `e:${event.id}`, event });
    }
    return out;
  }, [live.items, showEvents, explore.events, selected]);

  function selectVenue(id: string | null) {
    setBaseId(null);
    setVenueId(id);
    if (id) {
      setSelectedId(null);
      const it = live.items.find((x) => x.v.id === id);
      repositories.analytics.log('venue_card_opened', { venue_id: id, has_live: !!it && it.view.freshness !== 'none' });
    }
  }

  function selectEvent(id: string | null) {
    setSelectedId(id);
    if (id) setVenueId(null);
    if (id) {
      if (sheetIndex === 0) sheetRef.current?.snapToIndex(1);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    }
  }

  async function useMyLocation() {
    setPlaceOpen(false);
    await location.setNeighborhood(null);
    const p = await location.request();
    if (p) mapRef.current?.animateTo(regionAround(p));
  }

  const placeLabel = location.neighborhood?.name ?? (location.position ? 'Perto de você' : 'São Paulo');
  const filterCount = activeFilterCount(explore.filters);
  const now = new Date();
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const withReport = live.liveCount;

  const header = (
    <View style={styles.sheetHeader}>
      <View style={styles.liveLine}>
        {withReport > 0 ? <LiveDot /> : null}
        <Text variant="mono" tone={withReport > 0 ? 'live' : 'muted'}>
          {withReport > 0
            ? `${withReport} ${withReport === 1 ? 'lugar com relato' : 'lugares com relato'} · ${clock}`
            : `ninguém contou ainda nesta área · ${clock}`}
        </Text>
        {live.loading || explore.loading ? <ActivityIndicator size="small" color={colors.textMuted} style={styles.spinner} /> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md }}>
        <Text variant="title" style={{ fontSize: 24, lineHeight: 29, flex: 1 }}>Agora</Text>
        <Text variant="body" tone="secondary">{live.items.length} {live.items.length === 1 ? 'lugar' : 'lugares'}</Text>
      </View>

      {showEvents && selected && founderIds.has(selected.id) ? (
        <View style={styles.founderHint} accessible accessibilityLabel="Tem fundador do FOMO neste rolê agora">
          <View style={styles.founderRing} />
          <Text variant="caption" tone="secondary" style={styles.flex}>
            <Text variant="caption" style={{ fontWeight: '800', color: colors.text }}>Tem fundador aqui agora. </Text>
            O anel colorido no mapa marca rolês com gente que entrou no FOMO na fase de testes.
          </Text>
        </View>
      ) : showEvents && !selected && founderIds.size > 0 ? (
        <View style={styles.founderHint}>
          <View style={styles.founderRing} />
          <Text variant="caption" tone="secondary" style={styles.flex}>Anel colorido no mapa = fundador do FOMO no rolê agora.</Text>
        </View>
      ) : null}

      {location.status === 'prompt' && !location.neighborhood ? (
        <View style={styles.locCard}>
          <Text variant="caption" tone="secondary" style={styles.flex}>
            Ver distâncias e o que está perto? Usamos sua localização só agora, uma vez.
          </Text>
          <Button label="Permitir" variant="secondary" onPress={useMyLocation} />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={styles.root}>
      <ExploreMap
        ref={mapRef}
        initialRegion={initialRegion}
        events={explore.events}
        selectedId={selectedId}
        onSelect={selectEvent}
        onRegionChangeComplete={explore.setRegion}
        liveVenues={live.items}
        selectedVenueId={venueId}
        onVenueSelect={selectVenue}
        founderIds={founderIds}
        userLocation={location.neighborhood ? null : location.position}
        userAccuracyM={location.neighborhood ? null : location.accuracyM}
        topInset={topOverlayH}
        bottomInset={sheetH}
        basePlaces={base.places}
        baseRender={base.render}
        onBasePress={(id) => { setVenueId(null); setSelectedId(null); setBaseId(id); }}
      />
      {basePick ? <BasePeekCard place={basePick} bottom={sheetH + spacing.md} onClose={() => setBaseId(null)} /> : null}
      {base.label ? (
        <View pointerEvents="none" style={[styles.labBadge, { top: topOverlayH + spacing.sm }]} accessibilityLabel={base.label}>
          <Text variant="caption" style={{ fontWeight: '700' }}>{base.label}</Text>
        </View>
      ) : null}

      {/* Topo: marca, região, busca e filtros */}
      <View style={[styles.top, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
        <View style={styles.topRow}>
          {searchOpen ? (
            <View style={styles.search}>
              <Search size={18} color={colors.textMuted} />
              <TextInput
                autoFocus
                value={searchInput}
                onChangeText={setSearchInput}
                placeholder="Nome do lugar ou bairro"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                returnKeyType="search"
                accessibilityLabel="Buscar lugar por nome ou bairro"
              />
              <IconButton label="Fechar busca" icon={<X size={18} color={colors.textSecondary} />} onPress={() => { setSearchOpen(false); setSearchInput(''); }} />
            </View>
          ) : (
            <>
              <FomoLockup size={22} />
              <View style={styles.flex} />
              <Pressable onPress={() => setPlaceOpen(true)} style={styles.placePill} accessibilityRole="button" accessibilityLabel={`Região: ${placeLabel}. Alterar`}>
                <Text variant="mono" style={{ fontWeight: '700' }}>{placeLabel}</Text>
                <ChevronDown size={14} color={colors.textSecondary} />
              </Pressable>
              <Pressable onPress={() => setSearchOpen(true)} style={styles.roundBtn} accessibilityRole="button" accessibilityLabel="Buscar">
                <Search size={18} color={colors.text} />
              </Pressable>
            </>
          )}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label="Tudo" selected={chip === null} onPress={() => setChip(null)} />
          {(tags.data ?? []).map((t) => (
            <Chip
              key={t.slug}
              label={t.label}
              selected={chip === t.slug}
              onPress={() => {
                const next = chip === t.slug ? null : t.slug;
                setChip(next);
                setVenueId(null);
                if (next) repositories.analytics.log('chip_selected', { chip: next });
              }}
            />
          ))}
          <Pressable
            onPress={() => { setShowEvents((x) => !x); setSelectedId(null); }}
            style={[styles.filterBtn, showEvents && styles.filterBtnOn]}
            accessibilityRole="switch"
            accessibilityState={{ checked: showEvents }}
            accessibilityLabel="Mostrar rolês marcados"
          >
            <CalendarDays size={16} color={colors.text} />
            <Text variant="label">Rolês</Text>
          </Pressable>
          {showEvents ? (
            <Pressable onPress={() => setFiltersOpen(true)} style={[styles.filterBtn, filterCount > 0 && styles.filterBtnOn]} accessibilityRole="button" accessibilityLabel={`Filtros dos rolês${filterCount ? `, ${filterCount} ativos` : ''}`}>
              <SlidersHorizontal size={16} color={colors.text} />
              {filterCount ? <Text variant="label">{filterCount}</Text> : null}
            </Pressable>
          ) : null}
        </ScrollView>
      </View>

      {/* Localização imprecisa (comum no computador ou com GPS desligado): avisa com honestidade */}
      {!location.neighborhood && location.position && (location.accuracyM ?? 0) > 300 ? (
        <Appear kind="fade" style={[styles.accuracy, { bottom: sheetH + spacing.md + 6 }]}>
          <Text variant="mono" tone="secondary" style={{ fontSize: 11 }}>
            precisão ~{(location.accuracyM ?? 0) >= 1000 ? `${((location.accuracyM ?? 0) / 1000).toFixed(1).replace('.', ',')} km` : `${location.accuracyM} m`} · ative o GPS
          </Text>
        </Appear>
      ) : null}

      {/* À noite, perto de um lugar do FOMO: check-in num toque */}
      {selectedVenue ? (
        <Appear kind="fade" style={[styles.peek, { bottom: sheetH + spacing.md }]}>
          <VenuePeekCard item={selectedVenue} onClose={() => setVenueId(null)} />
        </Appear>
      ) : null}

      {!searchOpen && !location.neighborhood && !selectedVenue ? (
        <NearbyCheckinCard position={location.position} accuracyM={location.accuracyM} bottom={sheetH + spacing.md + 64} />
      ) : null}

      {/* Centralizar na minha localização */}
      <Pressable
        onPress={async () => {
          // mostra a última posição já, e refina com uma leitura nova (precisão alta)
          if (location.position) mapRef.current?.animateTo(regionAround(location.position, 0.02));
          const p = await location.request();
          if (p) {
            await location.setNeighborhood(null);
            mapRef.current?.animateTo(regionAround(p, 0.02));
          } else if (!location.position) setPlaceOpen(true);
        }}
        style={[styles.locate, { bottom: sheetH + spacing.md }]}
        accessibilityRole="button"
        accessibilityLabel="Centralizar na minha localização"
      >
        <LocateFixed size={20} color={colors.text} />
      </Pressable>

      <BottomSheet
        ref={sheetRef}
        index={0}
        snapPoints={SNAPS}
        onChange={(i) => setSheetIndex(Math.max(0, i))}
        bottomInset={barSpace}
        style={styles.sheet}
        backgroundStyle={styles.sheetBg}
        handleIndicatorStyle={styles.handle}
        enableDynamicSizing={false}
      >
        <BottomSheetFlatList<Row>
          ref={listRef}
          data={rows}
          keyExtractor={(r: Row) => r.key}
          ListHeaderComponent={header}
          renderItem={({ item: r, index }: { item: Row; index: number }) =>
            r.type === 'divider' ? (
              <View style={styles.divider}>
                <Text variant="section">{r.label}</Text>
                {r.hint ? <Text variant="caption" tone="secondary">{r.hint}</Text> : null}
              </View>
            ) : r.type === 'venue' ? (
              <Appear index={Math.min(index, 12)}>
                <LiveVenueRow item={r.item} selected={r.item.v.id === venueId} onPress={() => selectVenue(r.item.v.id)} />
              </Appear>
            ) : (
              <LiveEventRow
                event={r.event}
                selected={r.event.id === selectedId}
                onPress={() => router.push({ pathname: '/event/[id]', params: { id: r.event.id } })}
              />
            )
          }
          ItemSeparatorComponent={() => <View style={{ height: 2 }} />}
          contentContainerStyle={[styles.list, { paddingBottom: spacing.xxl }]}
          ListEmptyComponent={
            live.loading ? undefined : live.error ? (
              <StateView tone="error" title="Não deu para carregar o mapa" description="Verifique a conexão." actionLabel="Tentar de novo" onAction={live.retry} />
            ) : (
              <StateView
                icon={<SearchX size={24} color={colors.textSecondary} />}
                title="Nenhum lugar nesta área"
                description={explore.query ? `Nada para "${explore.query}". Tente o nome do lugar ou do bairro.` : 'Afaste o mapa, troque de bairro ou escolha outra categoria.'}
                actionLabel={chip || explore.query ? 'Limpar busca e categoria' : undefined}
                onAction={chip || explore.query ? () => { setChip(null); setSearchInput(''); explore.setQuery(''); } : undefined}
              />
            )
          }
        />
      </BottomSheet>

      <FilterSheet visible={filtersOpen} value={explore.filters} hasOrigin={!!location.origin} onChange={explore.setFilters} onClose={() => setFiltersOpen(false)} />
      <PlacePicker
        visible={placeOpen}
        neighborhoods={neighborhoods.data ?? []}
        current={location.neighborhood}
        locationStatus={location.status}
        onUseLocation={useMyLocation}
        onPick={async (n) => {
          setPlaceOpen(false);
          await location.setNeighborhood(n);
          mapRef.current?.animateTo(regionAround(n.center));
        }}
        onClose={() => setPlaceOpen(false)}
      />
    </View>
  );
}

const glass = {
  backgroundColor: colors.glass,
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.1)',
} as const;

const styles = StyleSheet.create({
  labBadge: { position: 'absolute', alignSelf: 'center', paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.md, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.border },
  peek: { position: 'absolute', left: spacing.md, right: spacing.md, zIndex: 10 },
  divider: { paddingTop: spacing.lg, paddingBottom: spacing.xs, gap: 2 },
  accuracy: { position: 'absolute', right: 72, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(10,10,11,0.82)', borderWidth: 1, borderColor: colors.border },
  root: { flex: 1, backgroundColor: colors.background },
  top: { position: 'absolute', left: 0, right: 0, top: 0, gap: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, minHeight: 44 },
  flex: { flex: 1 },
  placePill: { ...glass, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, height: 40, paddingHorizontal: spacing.md, borderRadius: radius.pill },
  roundBtn: { ...glass, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  search: { ...glass, flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.md, borderRadius: radius.pill, height: hitTarget },
  input: { flex: 1, color: colors.text, fontSize: typography.body.fontSize },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  filterBtn: { ...glass, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, height: 36, paddingHorizontal: spacing.md, borderRadius: radius.pill },
  filterBtnOn: { borderColor: colors.accentPink },
  locate: { ...glass, position: 'absolute', right: spacing.lg, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  sheet: { marginHorizontal: 0 },
  sheetBg: { backgroundColor: colors.background, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderColor: colors.border },
  handle: { backgroundColor: colors.borderStrong, width: 36 },
  sheetHeader: { gap: spacing.xs, paddingBottom: spacing.lg },
  liveLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  spinner: { marginLeft: 'auto' },
  founderHint: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface },
  founderRing: { width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderTopColor: '#FF2E93', borderRightColor: '#8A3FFC', borderBottomColor: '#C6F432', borderLeftColor: '#FF2E93' },
  locCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface },
  list: { paddingHorizontal: spacing.lg },
});
