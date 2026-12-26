// Entrega a fila de push (push_queue): Web Push (PWA) e app instalado (serviço de push da Expo → FCM/APNs).
// Chamada só pelo cron do banco (cabeçalho x-cron-secret).
// Segredos (chave VAPID privada, segredo do cron) ficam no Vault do banco — nunca no app nem no código.
// EXPO_ACCESS_TOKEN (opcional): segredo da Edge Function, só se a "segurança de push" estiver ligada na conta Expo.
// Requer a migração 20261229000100_push_nativo (push_claim_all / push_done_all / recibos).
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  chunk, EXPO_BATCH, EXPO_RECEIPT_BATCH, EXPO_RECEIPTS, EXPO_SEND, expoHeaders, readReceipts, readTickets, toExpoMessage,
  type ExpoReceipt, type ExpoRow, type ExpoTicket,
} from './expo.ts';

const SUBJECT = 'https://fomo-ten-tau.vercel.app';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

type Row = ExpoRow & { kind: 'web' | 'expo'; p256dh: string | null; auth: string | null; image: string | null };

async function postJson<T>(url: string, body: unknown, headers: Record<string, string>): Promise<T | null> {
  try {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  const { data: cfg } = await db.rpc('push_config');
  const secret = cfg?.cron_secret as string | undefined;
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 });
  webpush.setVapidDetails(SUBJECT, cfg.vapid_public, cfg.vapid_private);
  const expoToken = Deno.env.get('EXPO_ACCESS_TOKEN') ?? null;

  const { data, error } = await db.rpc('push_claim_all', { p_limit: 200 });
  if (error) return new Response(error.message, { status: 500 });
  const rows = (data ?? []) as Row[];

  const sent = new Set<number>();
  const gone: string[] = [], ok: string[] = [], failed: string[] = [], ticketIds: string[] = [], ticketSubs: string[] = [];

  // Web Push: uma chamada por inscrição
  await Promise.all(rows.filter((r) => r.kind === 'web').map(async (r) => {
    try {
      await webpush.sendNotification(
        { endpoint: r.endpoint, keys: { p256dh: r.p256dh!, auth: r.auth! } },
        JSON.stringify({ title: r.title, body: r.body, url: r.url, tag: r.tag ?? undefined, image: r.image ?? undefined }),
        { TTL: 60 * 60 * 6, urgency: r.tag === 'nudge' ? 'normal' : 'high' },
      );
      sent.add(r.queue_id); ok.push(r.sub_id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { gone.push(r.sub_id); sent.add(r.queue_id); } else failed.push(r.sub_id);
    }
  }));

  // App instalado: lotes de até 100 para o serviço da Expo; um ticket por mensagem, na mesma ordem
  for (const batch of chunk(rows.filter((r) => r.kind === 'expo'), EXPO_BATCH)) {
    const res = await postJson<{ data?: ExpoTicket[] }>(EXPO_SEND, batch.map(toExpoMessage), expoHeaders(expoToken));
    const o = readTickets(batch, Array.isArray(res?.data) ? res!.data! : null);
    o.sent.forEach((id) => sent.add(id));
    gone.push(...o.gone); ok.push(...o.ok); failed.push(...o.failed); ticketIds.push(...o.ticketIds); ticketSubs.push(...o.ticketSubs);
  }

  const { error: doneErr } = await db.rpc('push_done_all', {
    p_sent: [...sent], p_gone: gone, p_ok: ok, p_failed: failed, p_ticket_ids: ticketIds, p_ticket_subs: ticketSubs,
  });
  if (doneErr) return new Response(doneErr.message, { status: 500 });

  // Recibos de 15 min atrás: é aqui que aparece o token de quem desinstalou o app
  let receiptsGone = 0;
  const { data: due } = await db.rpc('push_receipts_due', { p_limit: EXPO_RECEIPT_BATCH });
  const ids = ((due ?? []) as { id: string }[]).map((d) => d.id);
  if (ids.length) {
    const res = await postJson<{ data?: Record<string, ExpoReceipt> }>(EXPO_RECEIPTS, { ids }, expoHeaders(expoToken));
    const r = readReceipts(ids, res?.data ?? null);
    receiptsGone = r.gone.length;
    if (r.checked.length || r.gone.length) await db.rpc('push_receipts_done', { p_checked: r.checked, p_gone: r.gone });
  }

  return Response.json({ sent: sent.size, gone: gone.length, failed: failed.length, receipts: ids.length, receiptsGone });
});
