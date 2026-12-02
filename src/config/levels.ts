import type { LevelDefinition } from '@/types/domain';

/**
 * Tabela de níveis — CÓPIA DE EXIBIÇÃO / fallback offline.
 * A fonte de verdade é a tabela `level_definitions` no backend (configurável).
 * O cliente nunca calcula XP nem promove nível: só lê `profiles.level` / `profiles.xp`.
 * Limiares de minXp são iniciais e serão ajustados com dados reais.
 */
export const LEVELS: readonly LevelDefinition[] = [
  { level: 1, name: 'Novato', minXp: 0 },
  { level: 2, name: 'Saideiro', minXp: 150 },
  { level: 3, name: 'Rato do Rolê', minXp: 600 },
  { level: 4, name: 'Explorador Noturno', minXp: 1800 },
  { level: 5, name: 'Lenda da Madrugada', minXp: 4500 },
  { level: 6, name: 'Insider', minXp: 10000 },
  { level: 7, name: 'Lenda do FOMO', minXp: 20000 },
] as const;

/**
 * Requisitos além do XP (cópia de exibição de `level_requirements`; quem decide é o servidor).
 * Nível = o menor entre o que o XP permite e o que os requisitos permitem.
 */
export type LevelRequirement = { credibility: number; verifiedCheckins: number; reviews: number; posts: number; places: number; accountDays: number };
export const LEVEL_REQUIREMENTS: Record<number, LevelRequirement> = {
  4: { credibility: 20, verifiedCheckins: 8, reviews: 5, posts: 5, places: 5, accountDays: 0 },
  5: { credibility: 40, verifiedCheckins: 25, reviews: 15, posts: 15, places: 10, accountDays: 60 },
  6: { credibility: 60, verifiedCheckins: 60, reviews: 40, posts: 40, places: 20, accountDays: 180 },
  7: { credibility: 80, verifiedCheckins: 150, reviews: 100, posts: 100, places: 50, accountDays: 365 },
};

export function levelProgress(xp: number, levels: readonly LevelDefinition[] = LEVELS) {
  const sorted = [...levels].sort((a, b) => a.minXp - b.minXp);
  let current = sorted[0]!;
  for (const l of sorted) if (xp >= l.minXp) current = l;
  const next = sorted.find((l) => l.minXp > current.minXp) ?? null;
  const progress = next ? (xp - current.minXp) / (next.minXp - current.minXp) : 1;
  return { current, next, progress: Math.min(1, Math.max(0, progress)) };
}
