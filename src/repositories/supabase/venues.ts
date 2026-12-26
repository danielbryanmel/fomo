/** Lugares reais (tabela venues — só leitura, RLS pública). */
import { requireSupabase } from '@/lib/supabase/client';
import { distanceM } from '@/lib/geo';
import type { LiveVenuesResult, Venue, VenueFriendsNow, VenueNow, VenueTag } from '@/types/domain';
import type { VenuesRepository } from '../types';
import { friendlyError, toCategory, toEventView } from './mappers';
import { okIfDuplicate } from './duplicate';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sb = () => requireSupabase();
function check<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw friendlyError(r.error);
  return r.data;
}

export const toVenue = (r: Row): Venue => ({
  id: r.id, name: r.name, kind: r.kind, category: r.category ? toCategory(r.category) : null,
  neighborhood: r.neighborhood, address: r.address, latitude: r.latitude, longitude: r.longitude,
  geoPrecision: r.geo_precision, sourceUrl: r.source_url, checkedAt: r.checked_at,
});

export const venuesRepo: VenuesRepository = {
  async liveInBounds(q) {
    const b = q.bounds;
    const data = check(await sb().rpc('venues_live_in_bounds', {
      p_north: b.north, p_south: b.south, p_east: b.east, p_west: b.west,
      p_origin_lat: q.origin?.latitude ?? null, p_origin_lng: q.origin?.longitude ?? null,
      p_chip: q.chip, p_query: q.query.trim() || null, p_limit: 150,
    })) as LiveVenuesResult;
    return data;
  },
  async live(venueId) {
    return check(await sb().rpc('venue_live', { p_venue: venueId })) as VenueNow | null;
  },
  async friendsNow(venueId) {
    return check(await sb().rpc('venue_friends_now', { p_venue: venueId })) as VenueFriendsNow | null;
  },
  async leave(venueId) {
    check(await sb().rpc('leave_venue', { p_venue: venueId }));
  },
  async tags() {
    const rows = check(await sb().from('venue_tags').select('slug, label').order('position')) as VenueTag[];
    return rows;
  },
  async inBounds(b, origin) {
    const rows = check(await sb().from('venues').select('*, category:event_categories(*)')
      .gte('latitude', b.south).lte('latitude', b.north).gte('longitude', b.west).lte('longitude', b.east)
      .limit(200)) as Row[];
    return rows.map(toVenue).map((v) => ({ ...v, distanceM: origin ? Math.round(distanceM(origin, v)) : null }))
      .sort((a, z) => (a.distanceM ?? 0) - (z.distanceM ?? 0));
  },
  async getById(id) {
    const r = check(await sb().from('venues').select('*, category:event_categories(*)').eq('id', id).maybeSingle()) as Row | null;
    return r ? toVenue(r) : null;
  },
  async upcomingEvents(v) {
    const d = 0.0012; // ~120 m
    const rows = check(await sb().from('events').select('*, category:event_categories(*)')
      .eq('status', 'approved')
      .or(`venue_id.eq.${v.id},and(latitude.gte.${v.latitude - d},latitude.lte.${v.latitude + d},longitude.gte.${v.longitude - d},longitude.lte.${v.longitude + d})`)
      .gte('starts_at', new Date(Date.now() - 12 * 3600_000).toISOString())
      .order('starts_at').limit(10)) as Row[];
    return rows.map((r) => toEventView(r, false));
  },
  async recentEventIds(v) {
    const d = 0.0012;
    const rows = check(await sb().from('events').select('id')
      .or(`venue_id.eq.${v.id},and(latitude.gte.${v.latitude - d},latitude.lte.${v.latitude + d},longitude.gte.${v.longitude - d},longitude.lte.${v.longitude + d})`)
      .gte('starts_at', new Date(Date.now() - 180 * 86400_000).toISOString())
      .order('starts_at', { ascending: false }).limit(60)) as Row[];
    return rows.map((r) => r.id as string);
  },
  async savedVenues() {
    const me = (await sb().auth.getUser()).data.user?.id;
    if (!me) return [];
    const r = await sb().from('saved_venues').select('created_at, venue:venues(*, category:event_categories(*))').eq('user_id', me)
      .order('created_at', { ascending: false }).limit(200);
    // tabela ainda não existe neste banco (migração R4 pendente): recurso indisponível, sem erro na tela
    if (r.error && /saved_venues|42P01|PGRST205/i.test(`${(r.error as { code?: string }).code ?? ''} ${r.error.message}`)) return null;
    return (check(r) as Row[]).map((x) => x.venue).filter(Boolean).map(toVenue);
  },
  async toggleSavedVenue(venueId) {
    const me = (await sb().auth.getUser()).data.user?.id;
    if (!me) throw new Error('Entre na sua conta para salvar lugares.');
    const del = await sb().from('saved_venues').delete().eq('user_id', me).eq('venue_id', venueId).select('venue_id');
    if ((del.data ?? []).length) return false;
    okIfDuplicate(await sb().from('saved_venues').insert({ user_id: me, venue_id: venueId }), friendlyError);
    return true;
  },
  async credit(venueId) {
    const { data, error } = await sb().rpc('venue_credit', { p_venue: venueId });
    if (error || !data) return null;
    return data as { username: string; userId: string };
  },
  async addPlace(p) {
    const { data, error } = await sb().rpc('add_place', {
      p_name: p.name, p_lat: p.latitude, p_lng: p.longitude, p_address: p.address, p_kind: p.kind,
      p_neighborhood: p.neighborhood, p_osm_ref: p.osmRef, p_my_lat: p.me.latitude, p_my_lng: p.me.longitude,
    });
    if (error) {
      const m = String((error as { message?: string }).message ?? '');
      if (m.includes('too_far')) throw new Error('Você precisa estar no lugar (ou bem perto) para adicionar.');
      if (m.includes('rate_limited')) throw new Error('Você já adicionou muitos lugares hoje. Tenta amanhã.');
      if (m.includes('invalid_name')) throw new Error('Dá um nome com pelo menos 2 letras.');
      throw friendlyError(error);
    }
    return data as string;
  },
  async moderate(venueId, active) {
    check(await sb().rpc('moderate_venue', { p_venue: venueId, p_active: active }));
  },
  async openNight(venueId) {
    return check(await sb().rpc('open_venue_night', { p_venue_id: venueId })) as string;
  },
};
