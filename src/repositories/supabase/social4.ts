/**
 * Supabase: check-in seguro, stories de 24 h, sugestões de amizade e "cheguei bem" (migration 0012).
 * Autorização inteira no banco (RLS + RPCs). Aqui só consultas, upload e mapeamento.
 */
import * as Crypto from 'expo-crypto';
import { demoPhoto, isDemoPath } from '@/lib/demoPhotos';
import { requireSupabase } from '@/lib/supabase/client';
import type { EventPresence, GroupLocation, Highlight, PersonSuggestion, Story, StoryGroup } from '@/types/domain';
import type { CheckinsRepository, GroupsRepository, ProfilesRepository, StoriesRepository } from '../types';
import { friendlyError, toProfile } from './mappers';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
const sb = () => requireSupabase();
const STORY_URL_TTL = 6 * 60 * 60; // 6 h

async function uid(): Promise<string> {
  const { data } = await sb().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Entre na sua conta para continuar.');
  return id;
}
function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw friendlyError(res.error);
  return res.data;
}
const toPresence = (j: Row | null): EventPresence => ({ count: j?.count ?? null, few: !!j?.few, me: j?.me ?? null });

export const checkinsRepo: CheckinsRepository = {
  async presence(eventId) {
    return toPresence(check(await sb().rpc('event_presence', { p_event_id: eventId })) as Row);
  },
  async checkIn(eventId, visibility, revealMinutes) {
    return toPresence(check(await sb().rpc('check_in', { p_event_id: eventId, p_visibility: visibility, p_reveal_minutes: revealMinutes })) as Row);
  },
  async checkOut(eventId) {
    const me = await uid();
    check(await sb().from('check_ins').delete().eq('user_id', me).eq('event_id', eventId));
  },
};

const STORY_COLS = 'id, storage_path, width, height, caption, is_dual, visibility, created_at, expires_at, event:events(id, title)';

/** Linhas de `stories` (consulta direta, RLS decide) → Story com URL assinada. */
async function rowsToStories(rows: Row[]): Promise<Story[]> {
  const paths = rows.map((r) => r.storage_path as string).filter((p) => !isDemoPath(p));
  const urls = new Map<string, string>();
  for (let i = 0; i < paths.length; i += 100) {
    const { data } = await sb().storage.from('post-media').createSignedUrls(paths.slice(i, i + 100), STORY_URL_TTL);
    (data ?? []).forEach((d) => d.signedUrl && d.path && urls.set(d.path, d.signedUrl));
  }
  return rows
    .filter((r) => urls.has(r.storage_path) || demoPhoto(r.storage_path) !== undefined)
    .map((r): Story => ({
      id: r.id, photo: urls.has(r.storage_path) ? { uri: urls.get(r.storage_path)! } : demoPhoto(r.storage_path)!,
      width: r.width ?? 1080, height: r.height ?? 1920, caption: r.caption ?? null, isDual: !!r.is_dual, visibility: r.visibility,
      event: r.event ? { id: r.event.id, title: r.event.title } : null, createdAt: r.created_at, expiresAt: r.expires_at,
      seen: true, liked: false, views: null, likes: null,
    }));
}

export const storiesRepo: StoriesRepository = {
  async archive() {
    const me = await uid();
    const rows = check(await sb().from('stories').select(STORY_COLS).eq('author_id', me).order('created_at', { ascending: false }).limit(300)) as Row[];
    return rowsToStories(rows ?? []);
  },
  async highlights(userId) {
    const { data: sess } = await sb().auth.getSession();
    if (!sess.session) return [];
    const hs = (check(await sb().from('story_highlights').select('id, title, cover_story_id, position, story_highlight_items(added_at, story:stories(' + STORY_COLS + '))')
      .eq('owner_id', userId).order('position', { ascending: true })) ?? []) as Row[];
    const all = await rowsToStories(hs.flatMap((h) => (h.story_highlight_items ?? []).map((i: Row) => i.story).filter(Boolean)));
    const byId = new Map(all.map((x) => [x.id, x]));
    return hs
      .map((h): Highlight => {
        const stories = (h.story_highlight_items ?? [])
          .map((i: Row) => i.story && byId.get(i.story.id)).filter(Boolean)
          .sort((a: Story, b: Story) => a.createdAt.localeCompare(b.createdAt)) as Story[];
        const cover = stories.find((x) => x.id === h.cover_story_id) ?? stories[0];
        return { id: h.id, title: h.title, cover: cover?.photo ?? null, stories };
      })
      .filter((h) => h.stories.length > 0);
  },
  async saveHighlight(input) {
    return check(await sb().rpc('save_highlight', {
      p_id: input.id ?? null, p_title: input.title, p_story_ids: input.storyIds, p_cover: input.coverId ?? null,
    })) as string;
  },
  async deleteHighlight(id) {
    check(await sb().rpc('delete_highlight', { p_id: id }));
  },
  async tray() {
    const { data: s } = await sb().auth.getSession();
    if (!s.session) return [];
    const groups = (check(await sb().rpc('stories_tray')) ?? []) as Row[];
    const paths = groups.flatMap((g) => (g.stories ?? []).map((x: Row) => x.path as string)).filter((p) => !isDemoPath(p));
    const urls = new Map<string, string>();
    if (paths.length) {
      const { data } = await sb().storage.from('post-media').createSignedUrls(paths, STORY_URL_TTL);
      (data ?? []).forEach((d) => d.signedUrl && d.path && urls.set(d.path, d.signedUrl));
    }
    return groups.map((g): StoryGroup => ({
      author: toProfile(g.author),
      hasUnseen: !!g.hasUnseen,
      latestAt: g.latestAt,
      stories: (g.stories ?? [])
        .filter((x: Row) => urls.has(x.path) || demoPhoto(x.path) !== undefined)
        .map((x: Row): Story => ({
          id: x.id, photo: urls.has(x.path) ? { uri: urls.get(x.path)! } : demoPhoto(x.path)!, width: x.width ?? 1080, height: x.height ?? 1920, caption: x.caption ?? null,
          isDual: !!x.isDual, visibility: x.visibility, event: x.event ?? null, createdAt: x.createdAt, expiresAt: x.expiresAt,
          seen: !!x.seen, liked: !!x.liked, views: x.views ?? null, likes: x.likes ?? null,
        })),
    })).filter((g) => g.stories.length > 0);
  },
  async create(input, onProgress) {
    const me = await uid();
    const id = Crypto.randomUUID();
    const path = `${me}/stories/${id}.jpg`;
    const body = await (await fetch(input.photo.uri)).arrayBuffer();
    onProgress?.(0.2);
    const up = await sb().storage.from('post-media').upload(path, body, { contentType: 'image/jpeg', upsert: false });
    if (up.error) throw friendlyError(up.error);
    onProgress?.(0.8);
    try {
      check(await sb().rpc('create_story', {
        p_id: id, p_path: path, p_width: input.photo.width, p_height: input.photo.height,
        p_event_id: input.eventId, p_caption: input.caption, p_visibility: input.visibility, p_dual: input.isDual,
      }));
    } catch (e) {
      await sb().storage.from('post-media').remove([path]); // sem foto órfã
      throw e;
    }
    onProgress?.(1);
  },
  async view(storyId) {
    await sb().rpc('view_story', { p_story: storyId });
  },
  async viewers(storyId) {
    return ((check(await sb().rpc('story_viewers', { p_story: storyId })) ?? []) as Row[]).map((v) => ({ profile: toProfile(v.profile), viewedAt: v.viewedAt, liked: !!v.liked }));
  },
  async like(storyId) {
    return check(await sb().rpc('toggle_story_like', { p_story: storyId })) as boolean;
  },
  async reply(storyId, body) {
    return check(await sb().rpc('reply_story', { p_story: storyId, p_body: body.trim() })) as string;
  },
  async remove(storyId) {
    const r = check(await sb().from('stories').select('storage_path').eq('id', storyId).maybeSingle()) as Row | null;
    check(await sb().from('stories').delete().eq('id', storyId));
    if (r?.storage_path) await sb().storage.from('post-media').remove([r.storage_path]);
  },
};

export const profilesSuggest: Pick<ProfilesRepository, 'suggestions' | 'setDiscreetMode'> = {
  async setDiscreetMode(on) {
    check(await sb().rpc('set_discreet_mode', { p_on: on }));
  },
  async suggestions(limit = 20) {
    const { data: s } = await sb().auth.getSession();
    if (!s.session) return [];
    return ((check(await sb().rpc('suggested_people', { p_limit: limit })) ?? []) as Row[])
      .map((x): PersonSuggestion => ({ profile: toProfile(x.profile), reason: x.reason }))
      .filter((x) => !x.profile.isDemo); // demonstração desligada no beta com gente real
  },
};

export const groupsSafety: Pick<GroupsRepository, 'arrivedHome' | 'locations' | 'shareLocation' | 'stopSharing'> = {
  async locations(groupId) {
    return ((check(await sb().rpc('group_locations_json', { p_group: groupId })) ?? []) as Row[]).map((l): GroupLocation => ({
      profile: toProfile(l.profile), latitude: l.latitude, longitude: l.longitude, accuracyM: l.accuracyM ?? null, updatedAt: l.updatedAt, expiresAt: l.expiresAt,
    }));
  },
  async shareLocation(groupId, point, accuracyM, minutes) {
    return check(await sb().rpc('share_group_location', {
      p_group: groupId, p_lat: point.latitude, p_lng: point.longitude,
      p_accuracy: accuracyM == null ? null : Math.round(accuracyM), p_minutes: minutes ?? null,
    })) as string;
  },
  async stopSharing(groupId) {
    const me = await uid();
    check(await sb().from('group_locations').delete().eq('group_id', groupId).eq('user_id', me));
  },
  async arrivedHome(groupId) {
    return check(await sb().rpc('arrived_home', { p_group: groupId })) as number;
  },
};
