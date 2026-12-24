import { useAppSize } from '@/components/web/WebFrame';
import { Appear } from '@/components/motion';
import BottomSheet, { BottomSheetFlatList, type BottomSheetFlatListMethods } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { CalendarDays, ChevronDown, LocateFixed, Search, SearchX, SlidersHorizontal, X } from 'lucide-react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { LiveNowCard } from '@/features/explore/LiveNowCard';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FomoLockup } from '@/components/brand/FomoLockup';
import { LiveEventRow } from '@/components/live/LiveEventRow';
import { LiveVenueRow } from '@/components/live/LiveVenueRow';
import { ExploreMap, type ExploreMapHandle } from '@/components/map/ExploreMap';
import { Button, Chip, IconButton, LiveDot, Skeleton, StateView, Text } from '@/components/ui';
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
import { colors, controlHeight, radius, spacing, TAB_BAR_SPACE, typography } from '@/theme';
import type { MapEvent } from '@/types/domain';

/**
 * R1 · Direção C, "comando na base": busca, filtros e o que está acontecendo agora ficam na folha, ao alcance do
 * polegar; o topo só informa (marca + quantos lugares estão ao vivo). Recolhida, a folha mostra busca, filtros e o
 * carrossel "Acontecendo agora"; aberta, a lista completa. Tocar num lugar troca a folha pelo cartão do lugar.
 */
const COLLAPSED = 268;
const SNAPS = [COLLAPSED, '50%', '88%'];
const SNAP_RATIO = [0, 0.5, 0.88];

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
  const [searchInput, setSearchInput] = useState('');
  const [searchFocus, setSearchFocus] = useState(false);
  /** Filtro "Agora": só lugares com relato válido, na lista e no mapa (a base continua por baixo). */
  const [liveOnly, setLiveOnly] = useState(false);
  const [peekH, setPeekH] = useState(0);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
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

  const topOverlayH = insets.top + 64;
  const barSpace = TAB_BAR_SPACE - spacing.md + Math.max(insets.bottom - spacing.md, 0);
  const sheetH = sheetIndex === 0 ? COLLAPSED + barSpace : (height - barSpace) * (SNAP_RATIO[sheetIndex] ?? 0.5) + barSpace;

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
  const withLive = useMemo(() => live.items.filter((i) => i.view.freshness !== 'none'), [live.items]);
  const mapItems = liveOnly ? withLive : live.items;
  // carrossel: onde a noite está mais cheia primeiro (Lotado > Cheio > Tranquilo > Vazio), recente antes de envelhecendo
  const nowCards = useMemo(
    () => [...withLive]
      .sort((a, b) => (b.view.crowd ?? 0) - (a.view.crowd ?? 0) || (a.view.freshness === 'fresh' ? 0 : 1) - (b.view.freshness === 'fresh' ? 0 : 1) || (a.view.ageMin ?? 999) - (b.view.ageMin ?? 999))
      .slice(0, 10),
    [withLive],
  );
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const without = liveOnly ? [] : live.items.filter((i) => i.view.freshness === 'none');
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
  }, [live.items, withLive, liveOnly, showEvents, explore.events, selected]);

  function selectVenue(id: string | null) {
    setBaseId(null);
    setVenueId(id);
    if (id) {
      setSelectedId(null);
      // a folha recolhe e o cartão do lugar toma o lugar dela
      sheetRef.current?.snapToIndex(0);
      inputRef.current?.blur();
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
  // o que fica acima da folha (ou do cartão do lugar): botão de localização, avisos
  const overlayBottom = selectedVenue && peekH ? barSpace + peekH : sheetH;
  const searching = searchFocus || searchInput.length > 0;

  function openSearch() {
    sheetRef.current?.snapToIndex(2);
  }
  function cancelSearch() {
    setSearchInput('');
    explore.setQuery('');
    inputRef.current?.blur();
    setSearchFocus(false);
    sheetRef.current?.snapToIndex(0);
  }
  function openList() {
    setVenueId(null);
    sheetRef.current?.snapToIndex(1);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }

  const header = (
    <View style={styles.sheetHeader}>
      {/* Busca: no alcance do polegar. Focar abre a folha inteira, para o teclado não cobrir os resultados. */}
      <View style={styles.searchRow}>
        <View style={[styles.search, searchFocus && styles.searchOn]}>
          <Search size={18} color={colors.textSecondary} />
          <TextInput
            ref={inputRef}
            value={searchInput}
            onChangeText={setSearchInput}
            onFocus={() => { setSearchFocus(true); openSearch(); }}
            onBlur={() => setSearchFocus(false)}
            placeholder={`Buscar em ${placeLabel}`}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            returnKeyType="search"
            accessibilityLabel="Buscar lugar por nome ou bairro"
          />
          {searchInput ? (
            <IconButton label="Limpar busca" icon={<X size={18} color={colors.textSecondary} />} onPress={() => setSearchInput('')} />
          ) : (
            <Pressable onPress={() => setPlaceOpen(true)} style={styles.placePill} accessibilityRole="button" accessibilityLabel={`Região: ${placeLabel}. Alterar`} {...focusRing}>
              <Text variant="small" style={styles.placeText} numberOfLines={1}>{placeLabel}</Text>
              <ChevronDown size={14} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>
        {searching ? <Button label="Cancelar" variant="ghost" size="md" onPress={cancelSearch} /> : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipsScroll}>
        <Chip
          label={withReport > 0 ? `Agora · ${withReport}` : 'Agora'}
          selected={liveOnly}
          leading={<View style={[styles.chipDot, { backgroundColor: liveOnly ? colors.onSelected : colors.liveInk }]} />}
          onPress={() => {
            const next = !liveOnly;
            setLiveOnly(next);
            setVenueId(null);
            if (next) repositories.analytics.log('chip_selected', { chip: 'agora' });
          }}
        />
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
        <Chip
          label="Rolês"
          selected={showEvents}
          leading={<CalendarDays size={14} color={showEvents ? colors.onSelected : colors.chipText} />}
          onPress={() => { setShowEvents((x) => !x); setSelectedId(null); }}
        />
        {showEvents ? (
          <Chip
            label={filterCount ? `Filtros · ${filterCount}` : 'Filtros'}
            selected={filterCount > 0}
            leading={<SlidersHorizontal size={14} color={filterCount > 0 ? colors.onSelected : colors.chipText} />}
            onPress={() => setFiltersOpen(true)}
          />
        ) : null}
      </ScrollView>

      {/* Prioridade 1: o que está acontecendo agora (só relato real, com idade sempre visível) */}
      {withLive.length > 0 && !searching ? (
        <View style={styles.nowBlock}>
          <View style={styles.nowHead}>
            <LiveDot />
            <Text variant="headline" style={styles.flex}>Acontecendo agora</Text>
            <Text variant="caption" tone="muted">{clock}</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
            {nowCards.map((it) => (
              <LiveNowCard key={it.v.id} item={it} selected={it.v.id === venueId} onPress={() => selectVenue(it.v.id)} />
            ))}
          </ScrollView>
        </View>
      ) : live.loading && !live.items.length ? (
        <View style={styles.cards} accessibilityLabel="Carregando lugares" aria-busy>
          <Skeleton width={232} height={controlHeight.lg + spacing.sm} rounded={radius.button} />
          <Skeleton width={120} height={controlHeight.lg + spacing.sm} rounded={radius.button} />
        </View>
      ) : !searching ? (
        <View style={styles.quiet}>
          <Text variant="label" tone="secondary">Ninguém contou como está nesta área ainda · {clock}</Text>
          <Text variant="caption" tone="muted">Chegou num lugar? Toque nele e conte como está.</Text>
        </View>
      ) : null}

      <View style={styles.listHead}>
        <Text variant="section" style={styles.flex}>{searching && explore.query ? 'Resultados' : liveOnly ? 'Com relato agora' : 'Lugares nesta área'}</Text>
        <Text variant="caption" tone="secondary">{liveOnly ? withLive.length : live.items.length}</Text>
        {live.loading || explore.loading ? <ActivityIndicator size="small" color={colors.textMuted} /> : null}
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

      {location.status === 'prompt' && !location.neighborhood && !searching ? (
        <View style={styles.locCard}>
          <Text variant="caption" tone="secondary" style={styles.flex}>
            Ver distâncias e o que está perto? Usamos sua localização só agora, uma vez.
          </Text>
          <Button label="Permitir" variant="secondary" size="md" onPress={useMyLocation} />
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
        liveVenues={mapItems}
        selectedVenueId={venueId}
        onVenueSelect={selectVenue}
        founderIds={founderIds}
        userLocation={location.neighborhood ? null : location.position}
        userAccuracyM={location.neighborhood ? null : location.accuracyM}
        topInset={topOverlayH}
        bottomInset={overlayBottom}
        basePlaces={base.places}
        baseRender={base.render}
        onBasePress={(id) => { setVenueId(null); setSelectedId(null); setBaseId(id); }}
      />
      {basePick ? <BasePeekCard place={basePick} bottom={overlayBottom + spacing.md} onClose={() => setBaseId(null)} /> : null}
      {base.label ? (
        <View pointerEvents="none" style={[styles.labBadge, { top: topOverlayH + spacing.xs }]} accessibilityLabel={base.label}>
          <Text variant="small">{base.label}</Text>
        </View>
      ) : null}

      {/* Topo: só informa. Marca à esquerda; à direita, quantos lugares estão ao vivo agora (toque abre a lista). */}
      <View style={[styles.top, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
        <View style={styles.topRow} pointerEvents="box-none">
          <FomoLockup size={20} />
          <View style={styles.flex} pointerEvents="none" />
          <PressableScale
            onPress={openList}
            scaleTo={0.96}
            dataSet={{ focusring: '1' }}
            style={[styles.ticker, withReport > 0 && styles.tickerLive]}
            accessibilityRole="button"
            accessibilityLabel={withReport > 0 ? `${withReport} ${withReport === 1 ? 'lugar com relato' : 'lugares com relato'} agora nesta área. Ver lista` : 'Ninguém contou ainda nesta área. Ver lugares'}
          >
            <View style={[styles.tickerDot, { backgroundColor: withReport > 0 ? colors.liveInk : colors.textMuted }]} />
            <Text variant="label" style={styles.tickerText}>
              {withReport > 0 ? `${withReport} ao vivo · ${clock}` : `Sem relato agora · ${clock}`}
            </Text>
          </PressableScale>
        </View>
      </View>

      {/* Localização imprecisa (comum no computador ou com GPS desligado): avisa com honestidade */}
      {!location.neighborhood && location.position && (location.accuracyM ?? 0) > 300 ? (
        <Appear kind="fade" style={[styles.accuracy, { bottom: overlayBottom + spacing.md + 6 }]}>
          <Text variant="small" tone="secondary">
            precisão ~{(location.accuracyM ?? 0) >= 1000 ? `${((location.accuracyM ?? 0) / 1000).toFixed(1).replace('.', ',')} km` : `${location.accuracyM} m`} · ative o GPS
          </Text>
        </Appear>
      ) : null}

      {!searching && !location.neighborhood && !selectedVenue ? (
        <NearbyCheckinCard position={location.position} accuracyM={location.accuracyM} bottom={overlayBottom + spacing.md + controlHeight.md + spacing.sm} />
      ) : null}

      {/* Centralizar na minha localização: um controle só, logo acima da folha, no lado do polegar */}
      {sheetIndex < 2 ? <View style={[styles.locate, { bottom: overlayBottom + spacing.md }]}>
        <IconButton
          variant="glass"
          label="Centralizar na minha localização"
          icon={<LocateFixed size={20} color={colors.text} />}
          onPress={async () => {
            // mostra a última posição já, e refina com uma leitura nova (precisão alta)
            if (location.position) mapRef.current?.animateTo(regionAround(location.position, 0.02));
            const p = await location.request();
            if (p) {
              await location.setNeighborhood(null);
              mapRef.current?.animateTo(regionAround(p, 0.02));
            } else if (!location.position) setPlaceOpen(true);
          }}
        />
      </View> : null}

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
            ) : liveOnly && !explore.query ? (
              <StateView
                title="Nenhum relato agora nesta área"
                description="Ninguém contou como está por aqui recentemente. Os lugares continuam no mapa."
                actionLabel="Ver todos os lugares"
                onAction={() => setLiveOnly(false)}
              />
            ) : (
              <StateView
                icon={<SearchX size={24} color={colors.textSecondary} />}
                title="Nenhum lugar nesta área"
                description={explore.query ? `Nada para "${explore.query}". Tente o nome do lugar ou do bairro.` : 'Afaste o mapa, troque de bairro ou escolha outra categoria.'}
                actionLabel={chip || explore.query ? 'Limpar busca e categoria' : undefined}
                onAction={chip || explore.query ? () => { setChip(null); setLiveOnly(false); setSearchInput(''); explore.setQuery(''); } : undefined}
              />
            )
          }
        />
      </BottomSheet>

      {/* Lugar tocado: o cartão toma o lugar da folha (mesma base, mesmo raio); "Ver lugar" abre a ficha */}
      {selectedVenue ? (
        <Appear kind="fade" style={[styles.peek, { bottom: barSpace }]}>
          <View onLayout={(e) => setPeekH(e.nativeEvent.layout.height)}>
            <VenuePeekCard item={selectedVenue} onClose={() => setVenueId(null)} minHeight={COLLAPSED} />
          </View>
        </Appear>
      ) : null}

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

/** data-focusring: anel de foco do teclado na web (R0). */
const focusRing = { dataSet: { focusring: '1' } } as object;

const styles = StyleSheet.create({
  labBadge: { position: 'absolute', alignSelf: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.chip, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.borderSubtle },
  peek: { position: 'absolute', left: 0, right: 0, zIndex: 10 },
  divider: { paddingTop: spacing.lg, paddingBottom: spacing.xs, gap: spacing.xxs },
  accuracy: { position: 'absolute', right: spacing.lg + controlHeight.md + spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs + spacing.xxs, borderRadius: radius.pill, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.borderSubtle },
  root: { flex: 1, backgroundColor: colors.background },
  top: { position: 'absolute', left: 0, right: 0, top: 0 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, minHeight: controlHeight.md },
  flex: { flex: 1 },
  ticker: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: controlHeight.md, paddingHorizontal: spacing.md,
    borderRadius: radius.pill, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.borderSubtle,
  },
  tickerLive: { borderColor: colors.liveBorder },
  tickerDot: { width: 8, height: 8, borderRadius: radius.pill },
  tickerText: { fontWeight: '800' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  search: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.md, paddingRight: spacing.xs,
    minHeight: controlHeight.lg, borderRadius: radius.button, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderSubtle,
  },
  searchOn: { borderColor: colors.accent },
  // o contorno rosa do campo já marca o foco; o contorno padrão do navegador dentro dele sai
  input: { flex: 1, minWidth: 0, color: colors.text, fontSize: typography.body.fontSize, fontFamily: typography.body.fontFamily, minHeight: controlHeight.md, outlineWidth: 0, outlineStyle: 'none' as never },
  placePill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xxs, maxWidth: 140, minHeight: controlHeight.md,
    paddingHorizontal: spacing.sm, borderRadius: radius.chip, backgroundColor: colors.surfaceHigh,
  },
  placeText: { fontWeight: '800', flexShrink: 1 },
  chipsScroll: { marginHorizontal: -spacing.lg },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: 'center' },
  chipDot: { width: 7, height: 7, borderRadius: radius.pill },
  nowBlock: { gap: spacing.sm },
  nowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cards: { flexDirection: 'row', gap: spacing.sm },
  quiet: { gap: spacing.xxs, paddingVertical: spacing.xs },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md },
  locate: { position: 'absolute', right: spacing.lg },
  sheet: { marginHorizontal: 0 },
  sheetBg: { backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderWidth: 1, borderColor: colors.borderSubtle },
  handle: { backgroundColor: colors.borderStrong, width: 36 },
  sheetHeader: { gap: spacing.md, paddingBottom: spacing.xs },
  founderHint: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  // anel de fundador: as três cores da marca (rosa, violeta, lima)
  founderRing: { width: 18, height: 18, borderRadius: radius.pill, borderWidth: 3, borderTopColor: colors.accent, borderRightColor: colors.accentPurple, borderBottomColor: colors.live, borderLeftColor: colors.accent },
  locCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  list: { paddingHorizontal: spacing.lg },
});
