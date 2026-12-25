import { CROWD_LABEL } from '@/config/live';
import { publicUrl, shareOrCopy } from '@/lib/external';
import type { CrowdLevel } from '@/types/domain';

/** Texto de "chamar a galera" depois do relato: o que a própria pessoa acabou de contar, sem exagero. */
export function inviteText(place: string, crowd: CrowdLevel | null): string {
  return crowd ? `Tô no ${place}: ${CROWD_LABEL[crowd].toLowerCase()} agora. Bora?` : `Tô no ${place} agora. Bora?`;
}

/** Compartilha o rolê (link da página do rolê, que mostra o estado real ao abrir). Ninguém é marcado nem avisado. */
export function inviteFriends(place: string, crowd: CrowdLevel | null, eventId: string) {
  return shareOrCopy(inviteText(place, crowd), publicUrl(`/event/${eventId}`));
}
