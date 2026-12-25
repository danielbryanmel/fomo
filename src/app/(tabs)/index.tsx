import { useAppSize } from '@/components/web/WebFrame';
import { Appear } from '@/components/motion';
import BottomSheet, { BottomSheetFlatList, type BottomSheetFlatListMethods } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { LocateFixed, SearchX } from 'lucide-react-native';
import { MapFilterChips } from '@/features/explore/MapFilterChips';
import { MapNowBlock } from '@/features/explore/MapNowBlock';
import { MapSearchField } from '@/features/explore/MapSearchField';
import { MapTopBar } from '@/features/explore/MapTopBar';
import { MapSheetBackground, MapSheetHandle } from '@/features/explore/MapSheetHandle';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiveEventRow } from '@/components/live/LiveEventRow';
import { LiveVenueRow } from '@/components/live/LiveVenueRow';
import { ExploreMap, type ExploreMapHandle } from '@/components/map/ExploreMap';
import { Button, IconButton, StateView, Text } from '@/components/ui';
import { activeFilterCount, FilterSheet } from '@/features/explore/FilterSheet';
import { PlacePicker } from '@/features/explore/PlacePicker';
import { useExploreMap } from '@/features/explore/useExploreMap';
import { useLiveVenues, type LiveVenueItem } from '@/features/explore/useLiveVenues';
import { VenuePeekCard } from '@/features/venues/VenuePeekCard';
import { NearbyCheckinCard } from '@/features/places/NearbyCheckinCard';
import { useLocation } from '@/features/location/useLocation';
import { useBasePlaces } from '@/features/map/useBasePlaces';
import { BasePeekCard } from '@/features/map/BasePeekCard';
import { BaseResultRow } from '@/features/map/BaseResultRow';
import { useBaseSearch } from '@/features/map/useBaseSearch';
import { buildSheetRows, type SheetRow as Row } from '@/features/explore/sheetRows';
import { useAsync } from '@/hooks/useAsync';
import { DEFAULT_REGION, regionAround } from '@/lib/geo';
import { repositories } from '@/repositories';
import { colors, controlHeight, radius, spacing, TAB_BAR_SPACE } from '@/theme';
import type { MapEvent } from '@/types/domain';

/**
 * R1 · Direção C, "comando na base": busca, filtros e o que está acontecendo agora ficam na folha, ao alcance do
 * polegar; o topo só informa (marca + quantos lugares estão ao vivo). Recolhida, a folha mostra busca, filtros e o
 * carrossel "Acontecendo agora"; aberta, a lista completa. Tocar num lugar troca a folha pelo cartão do lugar.
 */
/** Folha recolhida: com o carrossel ao vivo, 296; sem relato, 224 (R1.1; +20 desde a consolidação: a alça virou botão de 44 px). */
const COLLAPSED_LIVE = 296;
const COLLAPSED_QUIET = 224;
const SNAP_RATIO = [0, 0.5, 0.88];
// a altura recolhida depende de haver algo ao vivo; as outras duas são fixas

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
  const [baseCardH, setBaseCardH] = useState(0); // o botão de localização sobe acima do cartão da base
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
  // carregando (esqueleto do carrossel) também usa a altura cheia: evita a folha encolher e crescer de novo na abertura
  const collapsed = live.liveCount > 0 || (live.loading && !live.items.length) ? COLLAPSED_LIVE : COLLAPSED_QUIET;
  const snaps = useMemo(() => [collapsed, '50%', '88%'], [collapsed]);
  const sheetH = sheetIndex === 0 ? collapsed + barSpace : (height - barSpace) * (SNAP_RATIO[sheetIndex] ?? 0.5) + barSpace;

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
  const shownNames = useMemo(() => live.items.map((i) => i.v.name), [live.items]);
  const baseHits = useBaseSearch(base.places, explore.query, location.origin, explore.region, liveOnly, shownNames);
  const rows = useMemo(
    () => buildSheetRows({ items: live.items, withLive, liveOnly, baseHits, events: showEvents ? explore.events : null, selected }),
    [live.items, withLive, liveOnly, showEvents, explore.events, selected, baseHits],
  );

  /** Resultado da base: igual a um lugar — a folha recolhe, o mapa vai até ele e o cartão "segundo a base" aparece. */
  function selectBase(hit: { id: string; lat: number; lon: number }) {
    setVenueId(null); setSelectedId(null); setBaseId(hit.id);
    sheetRef.current?.snapToIndex(0); inputRef.current?.blur();
    mapRef.current?.animateTo(regionAround({ latitude: hit.lat, longitude: hit.lon }, 0.01));
  }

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
      <MapSearchField
        inputRef={inputRef}
        value={searchInput}
        onChangeText={setSearchInput}
        focused={searchFocus}
        onFocus={() => { setSearchFocus(true); openSearch(); }}
        onBlur={() => setSearchFocus(false)}
        placeLabel={placeLabel}
        onPickPlace={() => setPlaceOpen(true)}
        searching={searching}
        onCancel={cancelSearch}
      />

      <MapFilterChips
        liveOnly={liveOnly}
        onToggleLive={() => {
          const next = !liveOnly;
          setLiveOnly(next);
          setVenueId(null);
          if (next) repositories.analytics.log('chip_selected', { chip: 'agora' });
        }}
        chip={chip}
        tags={tags.data ?? []}
        onChip={(next) => {
          setChip(next);
          setVenueId(null);
          if (next) repositories.analytics.log('chip_selected', { chip: next });
        }}
        showEvents={showEvents}
        onToggleEvents={() => { setShowEvents((x) => !x); setSelectedId(null); }}
        filterCount={filterCount}
        onFilters={() => setFiltersOpen(true)}
      />

      {/* Prioridade 1: o que está acontecendo agora (só relato real, com idade sempre visível) */}
      {!searching ? <MapNowBlock cards={nowCards} selectedId={venueId} onSelect={selectVenue} clock={clock} loading={live.loading && !live.items.length} /> : null}

      <View style={styles.listHead}>
        <Text variant="section" style={styles.flex}>{searching && explore.query ? 'Resultados' : liveOnly ? 'Com relato agora' : 'Lugares nesta área'}</Text>
        <Text variant="caption" tone="secondary">{liveOnly ? withLive.length : live.items.length + baseHits.length}</Text>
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
      {basePick ? <BasePeekCard place={basePick} bottom={overlayBottom + spacing.md} onClose={() => setBaseId(null)} onHeight={setBaseCardH} /> : null}
      {base.label ? (
        <View pointerEvents="none" style={[styles.labBadge, { top: topOverlayH + spacing.xs }]} accessibilityLabel={base.label}>
          <Text variant="small">{base.label}</Text>
        </View>
      ) : null}

      {/* Topo: só informa. Marca à esquerda; à direita, quantos lugares estão ao vivo agora (toque abre a lista). */}
      <MapTopBar top={insets.top + spacing.sm} count={withReport} clock={clock} onPress={openList} />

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
      {sheetIndex < 2 ? <View style={[styles.locate, { bottom: overlayBottom + spacing.md + (basePick && baseCardH ? baseCardH + spacing.sm : 0) }]}>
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
        snapPoints={snaps}
        onChange={(i) => setSheetIndex(Math.max(0, i))}
        bottomInset={barSpace}
        style={styles.sheet}
        // A11y: a folha não é um "slider" (padrão do gorhom = role=slider sem valores e focável, com filhos
        // interativos). Container sem papel; alça = botão com aria-expanded; fundo decorativo.
        accessible={false}
        accessibilityRole={null}
        accessibilityLabel={null}
        backgroundComponent={({ style }) => <MapSheetBackground style={[style, styles.sheetBg]} />}
        handleComponent={(p) => (
          <MapSheetHandle {...p} expanded={sheetIndex > 0} onToggle={() => sheetRef.current?.snapToIndex(sheetIndex > 0 ? 0 : 1)} />
        )}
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
            ) : r.type === 'base' ? (
              <BaseResultRow hit={r.hit} selected={r.hit.id === baseId} onPress={() => selectBase(r.hit)} />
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

      {/* Lugar tocado: o cartão toma o lugar da folha (mesma base, mesmo raio); "Ver lugar" abre a ficha.
          R1.1: sobe a partir da base (pin → cartão → ficha) e reanima ao trocar de lugar; com "reduzir movimento", só aparece. */}
      {selectedVenue ? (
        <Appear key={selectedVenue.v.id} kind="up" style={[styles.peek, { bottom: barSpace }]}>
          <View onLayout={(e) => setPeekH(e.nativeEvent.layout.height)}>
            <VenuePeekCard item={selectedVenue} onClose={() => setVenueId(null)} minHeight={collapsed} />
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

const styles = StyleSheet.create({
  labBadge: { position: 'absolute', alignSelf: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.chip, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.borderSubtle },
  peek: { position: 'absolute', left: 0, right: 0, zIndex: 10 },
  divider: { paddingTop: spacing.lg, paddingBottom: spacing.xs, gap: spacing.xxs },
  accuracy: { position: 'absolute', right: spacing.lg + controlHeight.md + spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs + spacing.xxs, borderRadius: radius.pill, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.borderSubtle },
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md },
  locate: { position: 'absolute', right: spacing.lg },
  sheet: { marginHorizontal: 0 },
  sheetBg: { backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderWidth: 1, borderColor: colors.borderSubtle },
  sheetHeader: { gap: spacing.md, paddingBottom: spacing.xs },
  founderHint: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  // anel de fundador: as três cores da marca (rosa, violeta, lima)
  founderRing: { width: 18, height: 18, borderRadius: radius.pill, borderWidth: 3, borderTopColor: colors.accent, borderRightColor: colors.accentPurple, borderBottomColor: colors.live, borderLeftColor: colors.accent },
  locCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  list: { paddingHorizontal: spacing.lg },
});
