// Entrar com @ + senha. O e-mail da conta é procurado aqui no servidor e NUNCA volta para o app:
// a resposta é só a sessão (se a senha confere) ou um erro genérico. Freio: 5 erros por @ a cada 15 min.
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

const ORIGINS = ['https://fomo-ten-tau.vercel.app', 'http://localhost:8081', 'http://localhost:8123'];
// Fora de produção (fomo-dev) libera os endereços de Preview da Vercel deste time. Em produção, só ORIGINS
// (a menos que ALLOWED_ORIGIN_PATTERN seja definido de propósito).
const PROD_REF = 'eecdustglctcjirfbsrr';
const PREVIEW_ORIGINS = /^https:\/\/fomo-[a-z0-9-]+-fomo-7d70\.vercel\.app$/;
const EXTRA = Deno.env.get('ALLOWED_ORIGIN_PATTERN');
const extraRe = EXTRA ? new RegExp(EXTRA) : URL_.includes(PROD_REF) ? null : PREVIEW_ORIGINS;
const allowed = (origin: string | null) => !!origin && (ORIGINS.includes(origin) || !!extraRe?.test(origin));
const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': allowed(origin) ? origin! : ORIGINS[0]!,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});

Deno.serve(async (req: Request) => {
  const h = cors(req.headers.get('origin'));
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...h, 'content-type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { headers: h });
  if (req.method !== 'POST') return json(405, { error: 'method' });

  let username = '', password = '';
  try {
    const b = await req.json();
    username = String(b.username ?? '').trim().replace(/^@/, '').toLowerCase();
    password = String(b.password ?? '');
  } catch {
    return json(400, { error: 'invalid' });
  }
  if (!/^[a-z0-9_.]{3,30}$/.test(username) || password.length < 6 || password.length > 200) return json(401, { error: 'invalid' });

  // freio por @ (contra adivinhar senha)
  const { data: fails } = await admin.rpc('login_failures', { p_username: username });
  if ((fails ?? 0) >= 5) return json(429, { error: 'rate' });

  const { data: prof } = await admin.from('profiles').select('id, is_demo').eq('username', username).maybeSingle();
  let email: string | null = null;
  if (prof && !prof.is_demo) {
    const { data } = await admin.auth.admin.getUserById(prof.id);
    email = data.user?.email ?? null;
  }
  if (!email) {
    await admin.rpc('login_failed', { p_username: username });
    return json(401, { error: 'invalid' });
  }

  const pub = createClient(URL_, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await pub.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    if (error && /rate/i.test(error.message)) return json(429, { error: 'rate' });
    if (error && /confirm/i.test(error.message)) return json(403, { error: 'confirm' });
    await admin.rpc('login_failed', { p_username: username });
    return json(401, { error: 'invalid' });
  }
  return json(200, { access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
