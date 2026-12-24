import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { GeoPoint, Neighborhood } from '@/types/domain';

export type LocationStatus = 'checking' | 'prompt' | 'granted' | 'denied' | 'unavailable';

const HOOD_KEY = 'fomo.neighborhood.v1';
const LAST_KEY = 'fomo.lastfix.v1';
const GRANTED_KEY = 'fomo.locgranted.v1';

async function remember(f: Fix) {
  try {
    await AsyncStorage.multiSet([
      [LAST_KEY, JSON.stringify({ ...f, at: Date.now() })],
      [GRANTED_KEY, '1'],
    ]);
  } catch {
    /* ignora */
  }
}

/**
 * Estado da permissão sem disparar o pedido.
 * Web: Permissions API (Chrome, Android, Safari 16+). Onde ela não existe, usamos a marca
 * de que a pessoa já aceitou antes — aí lemos direto, sem mostrar a nossa tela de pedido de novo.
 */
/**
 * iPhone/iPad: o Safari (e o app instalado na tela inicial) NÃO guarda a permissão de localização
 * entre aberturas, e a Permissions API responde "prompt" mesmo depois de aceita. Qualquer leitura
 * automática ao abrir vira um pedido novo — era o "pede minha localização toda vez".
 */
export const isIOSWeb = () =>
  Platform.OS === 'web' && typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/**
 * 'granted' = podemos ler SEM o navegador perguntar. 'remembered' = a pessoa já aceitou antes,
 * mas ler agora faria o navegador perguntar de novo (iOS) — então só lemos quando ela tocar.
 */
async function permissionState(): Promise<'granted' | 'remembered' | 'denied' | 'prompt'> {
  if (Platform.OS === 'web') {
    let api: PermissionState | null = null;
    try {
      const nav = navigator as Navigator & { permissions?: Permissions };
      if (nav.permissions?.query) api = (await nav.permissions.query({ name: 'geolocation' as PermissionName })).state;
    } catch {
      /* Safari antigo */
    }
    if (api === 'denied') return 'denied';
    if (api === 'granted' && !isIOSWeb()) return 'granted';
    try {
      if ((await AsyncStorage.getItem(GRANTED_KEY)) === '1') return 'remembered';
    } catch {
      /* ignora */
    }
    return api === 'granted' ? 'remembered' : 'prompt';
  }
  const perm = await Location.getForegroundPermissionsAsync();
  if (perm.granted) return 'granted';
  return perm.canAskAgain === false ? 'denied' : 'prompt';
}

/**
 * Localização sob demanda (decisão V2):
 *  - NÃO pede permissão ao abrir o app; só quando a pessoa toca em "Usar minha localização";
 *  - depois de aceita, fica lembrada: nas próximas aberturas a posição vem direto, sem pedir de novo;
 *  - só "enquanto o app está em uso" (foreground), leitura pontual — sem watchPosition/background;
 *  - se negada ou indisponível, o app funciona por bairro escolhido manualmente.
 */
export function useLocation() {
  const [status, setStatus] = useState<LocationStatus>('checking');
  const [position, setPosition] = useState<GeoPoint | null>(null);
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const [neighborhood, setNeighborhoodState] = useState<Neighborhood | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [saved, last] = await Promise.all([AsyncStorage.getItem(HOOD_KEY), AsyncStorage.getItem(LAST_KEY)]);
        if (saved && alive) setNeighborhoodState(JSON.parse(saved) as Neighborhood);
        // mostra na hora a última posição conhecida (até 24 h)
        if (last && alive) {
          const l = JSON.parse(last) as { point: GeoPoint; accuracyM: number | null; at: number };
          if (Date.now() - l.at < 24 * 3600_000) {
            setPosition(l.point);
            setAccuracyM(l.accuracyM);
          }
        }
      } catch {
        /* storage indisponível */
      }
      try {
        const st = await permissionState();
        if (!alive) return;
        if (st === 'granted') {
          setStatus('granted');
          void readFix().then((f) => {
            if (alive && f) apply(f);
          });
        } else if (st === 'remembered') {
          // já aceitou antes: usa a última posição guardada e NÃO dispara o pedido do navegador.
          // Posição nova só quando a pessoa toca no botão de localização.
          setStatus('granted');
        } else if (st === 'denied') {
          setStatus('denied');
        } else {
          setStatus('prompt');
        }
      } catch {
        if (alive) setStatus('unavailable');
      }
    })();
    const apply = (f: Fix) => {
      setPosition(f.point);
      setAccuracyM(f.accuracyM);
      void remember(f);
    };
    return () => {
      alive = false;
    };
  }, []);

  /** Pede permissão (contextual) e faz UMA leitura. A permissão fica lembrada. */
  const request = useCallback(async (): Promise<GeoPoint | null> => {
    try {
      if (Platform.OS === 'web') {
        // no navegador, a própria leitura dispara o pedido; se a pessoa aceitar, lembramos para sempre
        const f = await webBestFix();
        if (!f) {
          const st = await permissionState();
          setStatus(st === 'denied' ? 'denied' : st === 'remembered' ? 'granted' : 'prompt');
          return null;
        }
        setStatus('granted');
        setPosition(f.point);
        setAccuracyM(f.accuracyM);
        void remember(f);
        return f.point;
      }
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setStatus(perm.canAskAgain === false ? 'denied' : 'prompt');
        return null;
      }
      setStatus('granted');
      const f = await readFix();
      setPosition(f?.point ?? null);
      setAccuracyM(f?.accuracyM ?? null);
      if (f) void remember(f);
      return f?.point ?? null;
    } catch {
      setStatus('unavailable');
      return null;
    }
  }, []);

  const setNeighborhood = useCallback(async (n: Neighborhood | null) => {
    setNeighborhoodState(n);
    try {
      if (n) await AsyncStorage.setItem(HOOD_KEY, JSON.stringify(n));
      else await AsyncStorage.removeItem(HOOD_KEY);
    } catch {
      /* ignora */
    }
  }, []);

  /** Origem para distâncias: bairro escolhido tem prioridade explícita; senão, posição. */
  const origin: GeoPoint | null = neighborhood?.center ?? position;

  return { status, position, accuracyM, neighborhood, origin, request, setNeighborhood, refresh: readOnce };
}

export type Fix = { point: GeoPoint; accuracyM: number | null };

/**
 * Web: o navegador entrega primeiro uma posição grosseira (Wi-Fi/IP) e vai refinando.
 * Ouvimos por no máximo ~8 s e ficamos com a MELHOR leitura (para cedo se chegar a ≤30 m).
 * Continua sendo leitura pontual: nada fica rodando depois (decisão V2: sem rastreamento).
 */
function webBestFix(timeoutMs = 8000): Promise<Fix | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    let best: GeolocationPosition | null = null;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      navigator.geolocation.clearWatch(id);
      clearTimeout(timer);
      resolve(best ? { point: { latitude: best.coords.latitude, longitude: best.coords.longitude }, accuracyM: Math.round(best.coords.accuracy) } : null);
    };
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (!best || p.coords.accuracy < best.coords.accuracy) best = p;
        if (p.coords.accuracy <= 30) finish();
      },
      () => finish(),
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
    );
    const timer = setTimeout(finish, timeoutMs);
  });
}

/** Leitura pontual com precisão alta + raio de incerteza. */
export async function readFix(): Promise<Fix | null> {
  if (Platform.OS === 'web') return webBestFix();
  try {
    const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { point: { latitude: cur.coords.latitude, longitude: cur.coords.longitude }, accuracyM: cur.coords.accuracy ?? null };
  } catch {
    return null;
  }
}

/** Leitura única com precisão equilibrada (economiza bateria). */
export async function readOnce(): Promise<GeoPoint | null> {
  if (Platform.OS === 'web') return (await webBestFix())?.point ?? null;
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 300 });
    if (last) return { latitude: last.coords.latitude, longitude: last.coords.longitude };
    const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { latitude: cur.coords.latitude, longitude: cur.coords.longitude };
  } catch {
    return null;
  }
}

/** Leitura precisa e fresca para validar relato no local (não usa cache). */
export async function readPreciseOnce(): Promise<GeoPoint | null> {
  return (await readPreciseFix())?.point ?? null;
}

/** Como readPreciseOnce, mas devolve também a precisão (R2a: o relato decide se a leitura do "Tô aqui" ainda serve). */
export async function readPreciseFix(): Promise<Fix | null> {
  try {
    // web: a própria leitura pede a permissão (pedir antes gerava DOIS pedidos no iPhone)
    if (Platform.OS === 'web') {
      const f = await webBestFix(10000);
      if (f) void remember(f);
      return f;
    }
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { point: { latitude: cur.coords.latitude, longitude: cur.coords.longitude }, accuracyM: cur.coords.accuracy != null ? Math.round(cur.coords.accuracy) : null };
  } catch {
    return null;
  }
}

/** Depois de uma leitura que falhou: foi a permissão negada (denied) ou o aparelho não conseguiu (unavailable)? */
export async function locationFailureReason(): Promise<'denied' | 'unavailable'> {
  try {
    if (Platform.OS === 'web') return (await permissionState()) === 'denied' ? 'denied' : 'unavailable';
    const perm = await Location.getForegroundPermissionsAsync();
    return perm.granted ? 'unavailable' : 'denied';
  } catch {
    return 'unavailable';
  }
}

/**
 * Endereço → coordenada. Nativo: geocodificador do sistema. Web: OpenStreetMap (Nominatim),
 * gratuito — uma consulta por toque (respeita a política de uso), com preferência por São Paulo.
 */
export async function geocodeAddress(address: string): Promise<GeoPoint | null> {
  if (!address.trim()) return null;
  if (Platform.OS === 'web') {
    try {
      const q = encodeURIComponent(address.trim());
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&viewbox=-47.2,-23.2,-46.2,-24.0&q=${q}`, {
        headers: { 'Accept-Language': 'pt-BR' },
      });
      const [hit] = (await r.json()) as { lat: string; lon: string }[];
      return hit ? { latitude: Number(hit.lat), longitude: Number(hit.lon) } : null;
    } catch {
      return null;
    }
  }
  try {
    const [hit] = await Location.geocodeAsync(address);
    return hit ? { latitude: hit.latitude, longitude: hit.longitude } : null;
  } catch {
    return null;
  }
}

/** Última posição guardada (sem pedir nada ao navegador). Usada para atalhos, nunca para validar presença. */
export async function lastKnownPoint(maxAgeMs = 3 * 3600_000): Promise<GeoPoint | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST_KEY);
    if (!raw) return null;
    const l = JSON.parse(raw) as { point: GeoPoint; at: number };
    return Date.now() - l.at < maxAgeMs ? l.point : null;
  } catch {
    return null;
  }
}
