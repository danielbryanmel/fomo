import { CROWD_LABEL } from '@/config/live';
import { publicUrl, shareOrCopy } from '@/lib/external';
import { repositories } from '@/repositories';
import type { CrowdLevel } from '@/types/domain';

/** Texto de "chamar a galera" depois do relato: o que a própria pessoa acabou de contar, sem exagero. */
export function inviteText(place: string, crowd: CrowdLevel | null): string {
  return crowd ? `Tô no ${place}: ${CROWD_LABEL[crowd].toLowerCase()} agora. Bora?` : `Tô no ${place} agora. Bora?`;
}

/** Compartilha o rolê (link da página do rolê, que mostra o estado real ao abrir). Ninguém é marcado nem avisado. */
export async function inviteFriends(place: string, crowd: CrowdLevel | null, eventId: string) {
  const r = await shareOrCopy(inviteText(place, crowd), publicUrl(`/event/${eventId}`));
  // aceito pelo servidor só depois da migração 20261227000100 (antes: recusado e ignorado)
  if (r !== 'failed') repositories.analytics.log('invite_shared', { event_id: eventId });
  return r;
}
