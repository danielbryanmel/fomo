// Roda antes do build na Vercel: sem as variáveis, o app cairia no modo demonstração
// local sem avisar — preferimos falhar o deploy com uma mensagem clara.
const need = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
const missing = need.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`\n✘ Faltam variáveis de ambiente: ${missing.join(', ')}\n  Vercel → Project → Settings → Environment Variables (veja docs/DEPLOY_WEB.md).\n`);
  process.exit(1);
}
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (/^sb_secret_/.test(key) || /service_role/.test(Buffer.from((key.split('.')[1] ?? ''), 'base64').toString())) {
  console.error('\n✘ A chave configurada é SECRETA (service_role/sb_secret). Use a chave publicável (sb_publishable_…).\n');
  process.exit(1);
}
// Isolamento: Preview NUNCA fala com o banco de produção, e Produção só fala com ele.
// VERCEL_ENV é definido pela própria Vercel: production | preview | development.
const PROD_REF = 'eecdustglctcjirfbsrr';
const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co/.exec(process.env.EXPO_PUBLIC_SUPABASE_URL)?.[1] ?? '?';
const vercelEnv = process.env.VERCEL_ENV;
if (vercelEnv === 'preview' && ref === PROD_REF) {
  console.error(`\n✘ Este é um build de PREVIEW apontando para o Supabase de PRODUÇÃO (${PROD_REF}).\n  Na Vercel, deixe EXPO_PUBLIC_SUPABASE_URL/PUBLISHABLE_KEY de produção só em "Production" e use o fomo-dev em "Preview".\n`);
  process.exit(1);
}
if (vercelEnv === 'production' && ref !== PROD_REF) {
  console.error(`\n✘ Build de PRODUÇÃO apontando para outro Supabase (${ref}). Esperado: ${PROD_REF}.\n`);
  process.exit(1);
}
// a chave precisa ser do mesmo projeto da URL (chave legada JWT traz o ref; a publicável não traz)
const keyRef = (() => { try { return JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64').toString()).ref; } catch { return undefined; } })();
if (keyRef && keyRef !== ref) {
  console.error(`\n✘ A chave é do projeto ${keyRef}, mas a URL é do projeto ${ref}.\n`);
  process.exit(1);
}
console.log(`✔ Variáveis de ambiente ok · Supabase ${ref} · ambiente ${vercelEnv ?? 'local'}`);
