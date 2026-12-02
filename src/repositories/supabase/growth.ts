/** Crescimento: convite, ranking da noite, fundadores no mapa — tudo calculado no servidor. */
import { requireSupabase } from '@/lib/supabase/client';
import type { GrowthRepository, NightRankItem } from '../types';
import { friendlyError } from './mappers';

const sb = () => requireSupabase();

export const growthRepo: GrowthRepository = {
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
