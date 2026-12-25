import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { lab } from '@/config/env';
import { synthBase, type BasePlace } from './baseLayer';
import { parseBase } from './baseData';

export type BaseSource = { places: BasePlace[]; render: 'gl' | 'dom'; label: string | null };

const NONE: BaseSource = { places: [], render: 'gl', label: null };

/**
 * E1 · De onde vem a camada de base.
 *  - Laboratório (Preview/local, `lab`): `?densidade=1000|3000|5000|9000` gera lugares SINTÉTICOS para medir desempenho;
 *    `&render=dom` desenha do jeito antigo para comparar. Nunca existe no build de produção.
 *  - Fora disso: arquivo estático da base por release (`/lugares/base.json`, formato compacto), se existir (hoje só no
 *    Preview da base, PR #30). Validado linha a linha por `parseBase`.
 */
export function useBasePlaces(): BaseSource {
  const [src, setSrc] = useState<BaseSource>(NONE);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search);
    const n = Number(q.get('densidade'));
    if (lab && Number.isFinite(n) && n > 0) {
      const render = q.get('render') === 'dom' ? 'dom' : 'gl';
      setSrc({ places: synthBase(Math.min(n, 20000)), render, label: `Laboratório: ${n} lugares sintéticos (${render === 'dom' ? 'HTML' : 'GPU'})` });
      return;
    }
    let alive = true;
    // Arquivo ausente: a Vercel devolve a página do app (HTML, status 200) — por isso confere o tipo antes de ler.
    // Arquivo inválido ou linha quebrada: parseBase descarta; nunca derruba o mapa (fica só com os curados).
    fetch('/lugares/base.json')
      .then((r) => (r.ok && /json/i.test(r.headers.get('content-type') ?? '') ? r.json() : null))
      .then((j: unknown) => {
        if (!alive || !j) return;
        const { places } = parseBase(j);
        if (places.length) setSrc({ places, render: 'gl', label: null });
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return src;
}
