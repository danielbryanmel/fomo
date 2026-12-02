import { Platform, Share } from 'react-native';
import { publicUrl } from './external';

/** Mensagem de convite para a fase de testes, já com o passo a passo do iPhone. */
export function inviteText() {
  const url = publicUrl('/');
  return [
    'Bora testar o FOMO comigo? É um app pra ver onde o rolê tá bom agora em SP: lotação, fila, vibe e quais amigos tão lá.',
    '',
    url,
    '',
    'iPhone: abre o link no Safari › botão Compartilhar › "Adicionar à Tela de Início". Depois abre o FOMO pelo ícone e ativa as notificações em Perfil › Configurações (sem isso o iPhone não avisa nada).',
    'Android: abre no Chrome e toca em "Instalar app".',
  ].join('\n');
}

/** Abre o compartilhamento do sistema com o convite; sem suporte, copia o texto. Devolve o que aconteceu. */
export async function inviteFriends(): Promise<'shared' | 'copied' | 'failed'> {
  const text = inviteText();
  try {
    if (Platform.OS === 'web') {
      const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
      if (nav.share) {
        await nav.share({ text });
        return 'shared';
      }
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
    await Share.share({ message: text });
    return 'shared';
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'shared';
    try {
      if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(text);
        return 'copied';
      }
    } catch {
      /* sem área de transferência */
    }
    return 'failed';
  }
}
