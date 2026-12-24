import { introShownThisLaunch } from '@/components/brand/LaunchIntro';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { onLiveChanged } from '@/features/live/liveEvents';
import { canReuse, originKey, type AreaResult } from '@/features/explore/areaCache';
import { compareLive, venueLiveView, type LiveLimits, type VenueLiveView } from '@/features/live/freshness';
import { regionToBounds, type Region } from '@/lib/geo';
import { repositories } from '@/repositories';
import type { GeoPoint, LiveVenue } from '@/types/domain';

export type LiveVenueItem = { v: LiveVenue; view: VenueLiveView };

const REFRESH_MS = 60_000; // nova consulta (só com a tela visível)
const TICK_MS = 30_000; // recalcula "há X min" e vencimento sem ir ao servidor

const visible = () => (Platform.OS === 'web' ? typeof document === 'undefined' || document.visibilityState === 'visible' : AppState.currentState === 'active');

/**
 * Mapa vivo: lugares da área visível com estado ao vivo.
 * O servidor agrega e ordena; o app só reaplica a validade ao relógio de agora (app aberto por horas)
 * usando os limites e o relógio do próprio servidor.
 */
/** `measure: false` para usos fora do mapa (ex.: Feed "Agora"): não registra `map_ready`, que mede só a abertura do mapa. */
export function useLiveVenues(region: Region, origin: GeoPoint | null, chip: string | null, query: string, { measure = true }: { measure?: boolean } = {}) {
  const [venues, setVenues] = useState<LiveVenue[]>([]);
  const [limits, setLimits] = useState<LiveLimits>({ ttlMin: 90, freshMin: 30 });
  const [offsetMs, setOffsetMs] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const req = useRef(0);
  // medição real: do abrir da tela até os lugares chegarem (uma vez por abertura)
  const t0 = useRef(Date.now());
  const measured = useRef(false);

  const last = useRef<AreaResult | null>(null);
  const load = useCallback(async (force = false) => {
    // R1.1: arraste pequeno dentro da área já consultada (e recente) não vai ao servidor
    const viewport = regionToBounds(region);
    const q = { chip, query, originKey: originKey(origin) };
    if (!force && canReuse(last.current, viewport, q)) return;
    const id = ++req.current;
    setLoading(true);
    setError(null);
    try {
      const pad = { ...region, latitudeDelta: region.latitudeDelta * 1.2, longitudeDelta: region.longitudeDelta * 1.2 };
      const bounds = regionToBounds(pad);
      const r = await repositories.venues.liveInBounds({ bounds, origin, chip, query });
      if (id !== req.current) return;
      last.current = { bounds, ...q, at: Date.now(), count: r.venues.length };
      const t = Date.now();
      const server = Date.parse(r.serverTime);
      setOffsetMs(Number.isNaN(server) ? 0 : server - t);
      setLimits({ ttlMin: r.ttlMin, freshMin: r.freshMin });
      setVenues(r.venues);
      setNow(t);
      setLoadedAt(t);
      if (measure && !measured.current) {
        measured.current = true;
        // Web: desde o início da navegação (inclui baixar o app pela rede do usuário); nativo: desde abrir a tela
        const ms = Platform.OS === 'web' && typeof performance !== 'undefined' ? Math.round(performance.now()) : t - t0.current;
        repositories.analytics.log('map_ready', { ms, results: r.venues.length, ...mapReadyContext() });
      }
    } catch (e) {
      if (id === req.current) setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      if (id === req.current) setLoading(false);
    }
  }, [region, origin, chip, query, measure]);

  // primeira consulta na hora; as seguintes (arrastar o mapa, digitar) esperam 250 ms para não disparar várias
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      void load();
      return;
    }
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  // relógio local para idade e vencimento; consulta nova a cada minuto se a tela estiver à vista
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    const refresh = setInterval(() => { if (visible()) void load(true); }, REFRESH_MS);
    const onVisible = () => { if (visible()) { setNow(Date.now()); void load(true); } };
    let sub: { remove: () => void } | null = null;
    // R2a: relato aceito em outra tela → recarrega a área já (o mapa continua montado embaixo da pilha)
    const offLive = onLiveChanged(() => { setNow(Date.now()); void load(true); });
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    else sub = AppState.addEventListener('change', onVisible);
    return () => {
      clearInterval(tick);
      clearInterval(refresh);
      offLive();
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
      sub?.remove();
    };
  }, [load]);

  const items = useMemo<LiveVenueItem[]>(
    () => venues.map((v) => ({ v, view: venueLiveView(v, now, limits, offsetMs) })).sort(compareLive),
    [venues, now, limits, offsetMs],
  );
  const liveCount = items.filter((i) => i.view.freshness !== 'none').length;

  return { items, liveCount, loading, error, retry: () => void load(true), loadedAt, now, offsetMs, limits };
}

/**
 * Contexto do map_ready, só com identificadores (o servidor descarta o resto). Sem localização e sem texto livre.
 * - source: web_cold = abriu o app direto no mapa (conta para o critério); web_nav = chegou ao mapa vindo de outra tela;
 *   native_screen = app nativo (tempo desde abrir a tela).
 * - state: first_open = a abertura do logo apareceu (1ª vez no aparelho); repeat = aberturas seguintes;
 *   hidden = a aba estava em segundo plano (tempo não representa a pessoa esperando; fica fora do relatório).
 * - step: tipo de rede que o navegador informa (4g, 3g, 2g, slow-2g) ou unknown (Safari/iPhone não informa).
 */
function mapReadyContext(): { source: string; state: string; step: string } {
  if (Platform.OS !== 'web') return { source: 'native_screen', state: introShownThisLaunch() ? 'first_open' : 'repeat', step: 'unknown' };
  let direct = true;
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const path = nav ? new URL(nav.name).pathname : '/';
    direct = path === '/' || path === '' || path === '/index';
  } catch { /* sem a API: assume direto */ }
  const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  return {
    source: direct ? 'web_cold' : 'web_nav',
    state: hidden ? 'hidden' : introShownThisLaunch() ? 'first_open' : 'repeat',
    step: conn && /^(slow-2g|2g|3g|4g)$/.test(conn) ? conn : 'unknown',
  };
}
