/**
 * Versão nova publicada? (web) Compara o script principal desta página com o da página publicada agora.
 * Checa ao voltar para o app e a cada 10 min. Quem avisa é o <UpdateBanner />.
 */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const entryOf = (html: string) => html.match(/\/_expo\/static\/js\/web\/entry-[a-z0-9]+\.js/)?.[0] ?? null;

function currentEntry(): string | null {
  if (typeof document === 'undefined') return null;
  const el = [...document.querySelectorAll('script[src]')].find((s) => /\/entry-[a-z0-9]+\.js/.test((s as HTMLScriptElement).src));
  return el ? entryOf((el as HTMLScriptElement).src) : null;
}

export function useNewVersion(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || __DEV__) return;
    const mine = currentEntry();
    if (!mine) return;
    let last = 0;
    const check = async () => {
      if (Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        const res = await fetch('/', { cache: 'no-store' });
        const live = entryOf(await res.text());
        if (live && live !== mine) setAvailable(true);
      } catch {
        /* sem rede: tenta depois */
      }
    };
    const onVis = () => document.visibilityState === 'visible' && void check();
    document.addEventListener('visibilitychange', onVis);
    const t = setInterval(check, 10 * 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(t);
    };
  }, []);
  return available;
}
