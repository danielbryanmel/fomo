import { isSupabaseConfigured } from '@/config/env';
import { gateMethods } from '@/features/legal/consent';
import { mockRepositories } from './mock';
import { supabaseRepositories } from './supabase';
import type { Repositories } from './types';

/**
 * Ponto único de troca de implementação:
 *  - .env com EXPO_PUBLIC_SUPABASE_URL + PUBLISHABLE_KEY → Supabase (dados reais, RLS);
 *  - sem .env → mock (demonstração / prévia Web).
 */
export const DATA_SOURCE: 'mock' | 'supabase' = isSupabaseConfigured ? 'supabase' : 'mock';

/**
 * Ações que exigem o aceite dos Termos (mesma lista do servidor, migração terms_gate).
 * Navegar, buscar, salvar, seguir, curtir, responder convite, denunciar, bloquear, preferências e
 * perfil continuam livres. Se uma ação nova publicar algo ou registrar presença, entra aqui E no banco.
 */
export const CONSENT_GATED = {
  live: ['submit'],
  events: ['submit', 'saveReview'],
  posts: ['create'],
  checkins: ['checkIn'],
  stories: ['create', 'reply'],
  messages: ['open', 'send', 'createGroup', 'addMembers'],
  groups: ['create', 'invite', 'createPoll', 'vote', 'shareLocation'],
  social: ['addComment'],
  venues: ['openNight', 'addPlace'],
} as const satisfies { [K in keyof Repositories]?: readonly (keyof Repositories[K])[] };

function withConsent(r: Repositories): Repositories {
  const out = { ...r };
  for (const [repo, names] of Object.entries(CONSENT_GATED) as [keyof Repositories, readonly string[]][]) {
    (out as Record<string, unknown>)[repo] = gateMethods(r[repo] as object, names as never);
  }
  return out;
}

export const repositories: Repositories = withConsent(DATA_SOURCE === 'supabase' ? supabaseRepositories : mockRepositories);

export type * from './types';
