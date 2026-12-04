/** Nativo: os cards de story são gerados só na versão web (PWA) por enquanto; o app cai no link. */
import type { PhotoSource } from '@/types/domain';

export type RecapCardInput = { username: string; nightTitle: string; photos: PhotoSource[]; stats: { value: string; label: string }[]; places: string[]; site: string };
export type PostCardInput = { username: string; displayName: string; place: string | null; caption: string | null; rating: number | null; photo: PhotoSource | null; site: string };

export type RankingCardInput = { nightTitle: string; items: { title: string; venueName: string | null; people: number | null; heat: string | null }[]; site: string };

export type YearCardInput = { year: number; username: string; stats: { value: string; label: string }[]; topPlace: string | null; badge: string | null; site: string };

export const storyCardsSupported = () => false;
export async function renderRecapCard(_: RecapCardInput): Promise<Blob> {
  throw new Error('Indisponível neste aparelho.');
}
export async function renderPostCard(_: PostCardInput): Promise<Blob> {
  throw new Error('Indisponível neste aparelho.');
}
export async function shareImage(_b: Blob, _f: string, _t: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  return 'cancelled';
}
export async function renderRankingCard(_: RankingCardInput): Promise<Blob> {
  throw new Error('Indisponível neste aparelho.');
}
export async function renderYearCard(_: YearCardInput): Promise<Blob> {
  throw new Error('Indisponível neste aparelho.');
}
