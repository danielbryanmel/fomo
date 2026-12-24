/**
 * R3 · Estado da ficha do lugar. Lógica pura (sem React), para a tela só desenhar.
 *
 * O "estado principal" responde uma pergunta só: o que dá para saber deste lugar AGORA, com o que o servidor mandou.
 * Nada é inventado: sem relato válido não há lotação; relato envelhecendo é dito como tal; rolê acontecendo sem relato
 * é "ninguém contou ainda", não "vazio".
 *
 *   ao_vivo          relato válido e recente, com lotação (servidor já aplicou o mínimo de pessoas)
 *   confirmando      relato válido e recente, mas abaixo do mínimo: o servidor ainda não mostra lotação
 *   desatualizado    o relato mais novo passou do tempo "fresco" (pode ter mudado), ainda dentro da validade
 *   role_sem_relato  tem rolê acontecendo aqui agora e ninguém contou como está
 *   quieto           nada acontecendo agora (nem relato válido, nem rolê no horário)
 */
export type Freshness = 'fresh' | 'aging' | 'none';
export type VenueHeadline = 'ao_vivo' | 'confirmando' | 'desatualizado' | 'role_sem_relato' | 'quieto';

export type HeadlineInput = {
  freshness: Freshness;
  /** Lotação que o servidor liberou (null abaixo do mínimo de pessoas). */
  crowd: number | null;
  /** Pessoas distintas com relato válido. */
  reportsCount: number;
  /** Há um rolê aprovado deste lugar no horário agora. */
  eventNow: boolean;
};

export function venueHeadline(i: HeadlineInput): VenueHeadline {
  if (i.freshness === 'fresh') return i.crowd ? 'ao_vivo' : i.reportsCount > 0 ? 'confirmando' : i.eventNow ? 'role_sem_relato' : 'quieto';
  if (i.freshness === 'aging') return 'desatualizado';
  return i.eventNow ? 'role_sem_relato' : 'quieto';
}

/** Textos do estado principal. `cta` é o rótulo da ação fixa no rodapé. */
export const HEADLINE_COPY: Record<VenueHeadline, { eyebrow: string; body: string; cta: string }> = {
  ao_vivo: { eyebrow: 'Agora', body: '', cta: 'Tô aqui' },
  confirmando: {
    eyebrow: 'Agora · falta confirmar',
    body: 'Já tem gente contando, mas ainda não o bastante para mostrar a lotação. Está aqui? Seu relato confirma.',
    cta: 'Tô aqui',
  },
  desatualizado: {
    eyebrow: 'Último relato',
    body: 'Faz um tempo que ninguém conta — pode ter mudado. Se você está aqui, atualize para todo mundo.',
    cta: 'Tô aqui',
  },
  role_sem_relato: {
    eyebrow: 'Rolê acontecendo agora',
    body: 'Ninguém contou como está ainda. Seja a primeira pessoa: leva menos de 10 segundos.',
    cta: 'Tô aqui',
  },
  quieto: {
    eyebrow: 'Agora',
    body: 'Sem relato agora. Chegou aqui? Conte como está e o lugar acende no mapa para a galera.',
    cta: 'Tô aqui',
  },
};

export type SectionKey = 'agora' | 'noite' | 'amigos' | 'fotos' | 'roles' | 'sobre';

export type SectionsInput = {
  headline: VenueHeadline;
  /** Horas com relato hoje (venue_live.timeline). */
  timelineHours: number;
  /** Amigos com check-in visível agora, ou eu mesmo com check-in. */
  friendsCount: number;
  photosCount: number;
  upcomingCount: number;
};

/**
 * Ordem das seções. "Agora" sempre primeiro; o que tem conteúdo real sobe; vazio não ocupa espaço
 * (exceto "Próximos rolês", que tem um convite curto, e "Sobre", que tem fonte e data de conferência).
 * Amigos vêm antes da linha da noite quando existem: gente conhecida decide mais que um gráfico.
 */
export function venueSections(i: SectionsInput): SectionKey[] {
  const out: SectionKey[] = ['agora'];
  if (i.friendsCount > 0) out.push('amigos');
  if (i.timelineHours > 0) out.push('noite');
  if (i.photosCount > 0) out.push('fotos');
  out.push('roles', 'sobre');
  return out;
}

/** Lugar colocado no mapa por alguém da galera e sem fonte conferida pela equipe. */
export function needsPlaceConfirmation(v: { sourceUrl: string | null }, credit: { username: string } | null): boolean {
  return !!credit && !v.sourceUrl;
}
