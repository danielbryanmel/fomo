/**
 * Primeira experiência (consolidação). Lógica pura + um sinalizador local, sem servidor.
 *
 * Regra de ouro: quando não há relato, o app DIZ que não há — e explica como acender o mapa. Nada de lotação,
 * movimento, "costuma encher" ou amigos que não existem. A única coisa que muda com a hora é o tom do convite.
 */
export type QuietInput = {
  /** Hora local 0–23. */
  hour: number;
  /** Esta pessoa ainda não mandou nenhum relato neste aparelho. */
  firstTime: boolean;
};

export type QuietCopy = { title: string; body: string; cta: string; steps: string[] | null };

/** Noite = 18h às 4h59 (quando faz sentido estar num rolê). */
export const isNight = (h: number) => h >= 18 || h < 5;

export const FIRST_STEPS = [
  'Chegou num lugar? Toque em "Tô aqui".',
  'Confirme o lugar (lemos sua localização uma vez, na hora).',
  'Diga como tá: lotação, fila e vibe. Pronto — o lugar acende no mapa.',
];

export function quietCopy({ hour, firstTime }: QuietInput): QuietCopy {
  const night = isNight(hour);
  return {
    title: night ? 'Ninguém contou como tá nesta área ainda' : 'Mapa quieto por enquanto',
    body: night
      ? 'O FOMO é feito por quem está nos lugares. Seja a primeira pessoa a contar hoje — o relato aparece com a hora, vale por pouco tempo e some sozinho.'
      : 'Os relatos aparecem quando a galera sai. De noite, quem chega num lugar conta como tá e o mapa acende.',
    cta: 'Tô aqui',
    steps: firstTime ? FIRST_STEPS : null,
  };
}

const KEY = 'fomo.primeiro-relato.v1';

/** Já mandou relato neste aparelho? Sem storage (modo privado), trata como já mandou: não insiste no tutorial. */
export function hasReportedHere(): boolean {
  try {
    return typeof localStorage === 'undefined' || localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
}

export function markReportedHere() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, '1');
  } catch {
    /* sem storage: ok */
  }
}
