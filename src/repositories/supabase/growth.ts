/** Crescimento: convite, ranking da noite, fundadores no mapa — tudo calculado no servidor. */
import { requireSupabase } from '@/lib/supabase/client';
import type { BetaWeek, GoingInfo, GrowthRepository, MyYear, HallEntry, Preferences, Honor, InviteStats, MyStatus, NightRankItem } from '../types';
import { friendlyError } from './mappers';

const sb = () => requireSupabase();

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().rpc(fn, args);
  if (error) throw friendlyError(error);
  return data as T;
}

export const growthRepo: GrowthRepository = {
  async eventGoing(eventId) {
    return (await rpc<GoingInfo>('event_going', { p_event: eventId })) ?? { total: 0, people: [] };
  },
  async hallShowcase() {
    const r = await rpc<HallEntry[]>('hall_showcase');
    return (r ?? []).map((x) => ({ ...x, credibility: Number(x.credibility) }));
  },
  async myYear(year) {
    return rpc<MyYear>('my_year', year ? { p_year: year } : {});
  },
  async answerInvite(eventId, inviter, going) {
    await rpc('answer_invite', { p_event: eventId, p_inviter: inviter ?? '', p_going: going });
  },
  async myInviteAnswer(eventId) {
    return (await rpc<boolean | null>('my_invite_answer', { p_event: eventId })) ?? null;
  },
  async myPreferences() {
    return rpc<Preferences>('my_preferences');
  },
  async acceptTerms(version) {
    await rpc('accept_terms', { p_version: version });
  },
  async setPreferences(categories, styles) {
    await rpc('set_preferences', { p_categories: categories, p_styles: styles });
  },
  async setNearby(on, lat, lng) {
    await rpc('set_nearby', on ? { p_on: true, p_lat: lat, p_lng: lng } : { p_on: false });
  },
  async betaMetrics(weeks = 8) {
    return (await rpc<BetaWeek[]>('beta_metrics', { p_weeks: weeks })) ?? [];
  },
  async myStatus() {
    const s = await rpc<MyStatus | null>('my_status');
    return s ? { ...s, counts: { ...s.counts, credibility: Number(s.counts.credibility) }, need: { ...s.need, credibility: Number(s.need.credibility) } } : null;
  },
  async hallOfFame(year) {
    const r = await rpc<HallEntry[]>('hall_of_fame', year ? { p_year: year } : {});
    return (r ?? []).map((x) => ({ ...x, credibility: Number(x.credibility) }));
  },
  async honors(userId) {
    return (await rpc<Honor[]>('profile_honors', { p_user: userId })) ?? [];
  },
  async inviteStats() {
    return rpc<InviteStats>('my_invite_stats');
  },
  async claimInvite(username) {
    const { data, error } = await sb().rpc('claim_invite', { p_username: username });
    if (error) throw friendlyError(error);
    return !!data;
  },
  async nightRanking() {
    const { data, error } = await sb().rpc('night_ranking');
    if (error) throw friendlyError(error);
    return (Array.isArray(data) ? data : []) as NightRankItem[];
  },
  async founderSpots() {
    const { data, error } = await sb().rpc('founder_spots');
    if (error) throw friendlyError(error);
    return (Array.isArray(data) ? data : []) as string[];
  },
};
