/**
 * Qual projeto Supabase cada ambiente da Vercel usa. Fonte única para o build (build-web.mjs) e para a
 * função de prévias (api/og.js).
 *
 *  - VERCEL_ENV=production → as variáveis configuradas na Vercel (precisam ser do projeto de produção;
 *    a trava em check-env.mjs barra qualquer outro).
 *  - VERCEL_ENV=preview ou development → SEMPRE o fomo-dev, mesmo que as variáveis da Vercel ainda
 *    apontem para produção. Assim nenhum Preview fala com o banco real por engano de configuração.
 *  - Sem VERCEL_ENV (máquina local) → o que estiver no .env, como sempre.
 *
 * URL e chave PUBLICÁVEL são públicas por natureza (vão dentro do app). Nunca coloque chave secreta aqui.
 */
export const PROD_REF = 'eecdustglctcjirfbsrr';
export const DEV = {
  ref: 'wxgedfotamcfqvewbfxh',
  url: 'https://wxgedfotamcfqvewbfxh.supabase.co',
  publishableKey: 'sb_publishable_ikfW9T9LAUrkpBNleGih_Q_U2VzUAD9',
};

export function refOf(url) {
  return /^https:\/\/([a-z0-9]+)\.supabase\.co/.exec(url ?? '')?.[1] ?? '';
}

/** Commit curto do build (a Vercel informa VERCEL_GIT_COMMIT_SHA); vazio fora da Vercel. */
export function buildCommit(env = process.env) {
  return /^[0-9a-f]{7,40}$/.test(env.VERCEL_GIT_COMMIT_SHA ?? '') ? env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : '';
}

/** Variáveis do Supabase que o build/função devem usar neste ambiente. */
export function resolveSupabaseEnv(env = process.env) {
  const vercelEnv = env.VERCEL_ENV;
  if (vercelEnv && vercelEnv !== 'production') {
    return {
      EXPO_PUBLIC_SUPABASE_URL: DEV.url,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: DEV.publishableKey,
      EXPO_PUBLIC_SUPABASE_ANON_KEY: '',
      forced: `fomo-dev (ambiente ${vercelEnv})`,
    };
  }
  return {
    EXPO_PUBLIC_SUPABASE_URL: env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
    forced: null,
  };
}
