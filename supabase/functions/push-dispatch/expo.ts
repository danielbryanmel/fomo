// Push do app instalado pelo serviço da Expo (que fala com FCM no Android e APNs no iPhone).
// Puro, sem imports: a Edge Function usa e os testes (scripts/push-nativo.test.mjs) rodam no Node.
// Documentação do serviço: https://docs.expo.dev/push-notifications/sending-notifications/

export const EXPO_SEND = 'https://exp.host/--/api/v2/push/send';
export const EXPO_RECEIPTS = 'https://exp.host/--/api/v2/push/getReceipts';
export const EXPO_BATCH = 100; // máximo de mensagens por chamada
export const EXPO_RECEIPT_BATCH = 300; // máximo recomendado de ids por consulta de recibos

export type ExpoRow = {
  queue_id: number; sub_id: string; platform: string | null; endpoint: string;
  title: string; body: string; url: string; tag: string | null;
};
export type ExpoMessage = {
  to: string; title: string; body: string; data: { url: string; tag?: string }; sound: 'default';
  priority: 'high' | 'normal'; channelId: string; ttl: number; collapseId?: string; threadId?: string;
};
export type ExpoTicket = { status: 'ok'; id: string } | { status: 'error'; message?: string; details?: { error?: string } };
export type ExpoReceipt = { status: 'ok' } | { status: 'error'; message?: string; details?: { error?: string } };

/** Canal do Android criado pelo app (src/features/push/push.native.ts). */
export const ANDROID_CHANNEL = 'default';

/** Uma linha da fila → mensagem da Expo. Mesmo texto, link e prioridade do Web Push. */
export function toExpoMessage(r: ExpoRow): ExpoMessage {
  const msg: ExpoMessage = {
    to: r.endpoint,
    title: r.title,
    body: r.body,
    data: { url: r.url.startsWith('/') ? r.url : '/', ...(r.tag ? { tag: r.tag } : {}) },
    sound: 'default',
    priority: r.tag === 'nudge' ? 'normal' : 'high',
    channelId: ANDROID_CHANNEL,
    ttl: 60 * 60 * 6,
  };
  // mesmo `tag` = a notificação nova substitui a anterior (como no Web Push)
  if (r.tag) { msg.collapseId = r.tag.slice(0, 64); msg.threadId = r.tag.slice(0, 64); }
  return msg;
}

export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export type Outcome = { sent: number[]; ok: string[]; gone: string[]; failed: string[]; ticketIds: string[]; ticketSubs: string[] };

/**
 * Resposta do envio (um ticket por mensagem, na mesma ordem) → o que gravar no banco.
 * DeviceNotRegistered = token morto (apaga). Outro erro = falha (o banco apaga após 10 seguidas).
 * Ticket "ok" ainda não é entrega garantida: guarda o id para conferir o recibo 15 min depois.
 * Resposta inteira com erro (rede, 5xx, credencial): tudo vira falha, e a fila tenta de novo.
 */
export function readTickets(rows: ExpoRow[], tickets: ExpoTicket[] | null): Outcome {
  const o: Outcome = { sent: [], ok: [], gone: [], failed: [], ticketIds: [], ticketSubs: [] };
  rows.forEach((r, i) => {
    const t = tickets?.[i];
    if (!t) { o.failed.push(r.sub_id); return; }
    if (t.status === 'ok') {
      o.sent.push(r.queue_id); o.ok.push(r.sub_id);
      if (t.id) { o.ticketIds.push(t.id); o.ticketSubs.push(r.sub_id); }
      return;
    }
    if (t.details?.error === 'DeviceNotRegistered') { o.gone.push(r.sub_id); o.sent.push(r.queue_id); return; }
    o.failed.push(r.sub_id);
  });
  return o;
}

/** Recibos → quais tickets conferidos e quais apontam token morto. Recibo ainda ausente fica para a próxima. */
export function readReceipts(ids: string[], receipts: Record<string, ExpoReceipt> | null): { checked: string[]; gone: string[] } {
  const checked: string[] = [], gone: string[] = [];
  for (const id of ids) {
    const r = receipts?.[id];
    if (!r) continue;
    if (r.status === 'error' && r.details?.error === 'DeviceNotRegistered') gone.push(id);
    else checked.push(id);
  }
  return { checked, gone };
}

/** Cabeçalhos: o token de acesso da Expo é opcional (só se a "segurança de push" estiver ligada na conta Expo). */
export function expoHeaders(accessToken?: string | null): Record<string, string> {
  return {
    'content-type': 'application/json', accept: 'application/json', 'accept-encoding': 'gzip, deflate',
    ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
  };
}
