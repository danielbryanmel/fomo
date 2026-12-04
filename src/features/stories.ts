import type { StoryGroup } from '@/types/domain';

/**
 * Cache da bandeja de stories: o visualizador abre na hora com o que a bandeja já carregou
 * (sem refazer a consulta nem as URLs assinadas).
 */
let tray: StoryGroup[] = [];
let fetchedAt = 0;
/** As URLs das fotos valem 6 h: depois de 5 h a bandeja guardada é recarregada antes de tocar. */
const STALE_MS = 5 * 60 * 60_000;
const listeners = new Set<() => void>();
/** Sequências avulsas (Memórias, Destaques): o visualizador toca só elas, sem avançar para outras pessoas. */
const playlists = new Map<string, { group: StoryGroup; start: number; at: number }>();

export const storyCache = {
  get: () => tray,
  set(groups: StoryGroup[]) {
    tray = groups;
    fetchedAt = Date.now();
  },
  isStale: () => Date.now() - fetchedAt > STALE_MS,
  /** Marca como vistos localmente (a bandeja perde o anel na hora). */
  markSeen(storyId: string) {
    tray = tray.map((g) => {
      if (!g.stories.some((s) => s.id === storyId)) return g;
      const stories = g.stories.map((s) => (s.id === storyId ? { ...s, seen: true } : s));
      return { ...g, stories, hasUnseen: stories.some((s) => !s.seen) && g.hasUnseen };
    });
    listeners.forEach((fn) => fn());
  },
  /** Avisa quem mostra a bandeja que algo mudou (novo story, story apagado). */
  changed() {
    listeners.forEach((fn) => fn());
  },
  on(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  /** Guarda uma sequência e devolve o id para abrir em /story/[id]. */
  play(key: string, group: StoryGroup, start = 0) {
    playlists.set(key, { group, start, at: Date.now() });
    return key;
  },
  /** Sequência avulsa ainda com fotos válidas (senão o visualizador volta para a origem, que recarrega). */
  playlist: (key: string) => {
    const p = playlists.get(key);
    return p && Date.now() - p.at < STALE_MS ? p : undefined;
  },
};
