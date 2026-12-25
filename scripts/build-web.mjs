// Build web da Vercel (e local): escolhe o Supabase pelo ambiente, confere (check-env) e exporta.
import { spawnSync } from 'node:child_process';
import { buildCommit, resolveSupabaseEnv } from './supabase-target.mjs';

const { forced, ...sb } = resolveSupabaseEnv(process.env);
for (const [k, v] of Object.entries(sb)) {
  if (v) process.env[k] = v;
  else delete process.env[k];
}
process.env.EXPO_PUBLIC_BUILD_COMMIT = buildCommit(process.env);
// laboratório (densidade simulada etc.) só em Preview/development; produção nunca
if (forced) process.env.EXPO_PUBLIC_LAB = '1';
else delete process.env.EXPO_PUBLIC_LAB;
if (forced) console.log(`ℹ Supabase deste build: ${forced} — as variáveis da Vercel deste ambiente foram ignoradas.`);

await import('./check-env.mjs'); // encerra o processo com erro se algo estiver errado

const r = spawnSync('npx', ['expo', 'export', '--platform', 'web'], { stdio: 'inherit', env: process.env });
if (r.status !== 0) process.exit(r.status ?? 1);

// Links universais / App Links: só com as variáveis das contas (APPLE_TEAM_ID, ANDROID_CERT_SHA256); senão nada.
{
  const { writeWellKnown } = await import('./well-known.mjs');
  const made = writeWellKnown('dist');
  if (made.length) console.log(`ℹ Links universais: ${made.join(', ')}`);
}

// Preview/development na Vercel: confere o pacote que VAI SER PUBLICADO e manda o resultado ao fomo-dev
// (função build-beacon). É a prova, vinda do próprio deploy, de qual Supabase está embutido.
// Build de produção NUNCA envia nada. Falha de rede aqui não derruba o build.
if (forced && process.env.VERCEL) {
  const { verifyDist } = await import('./verify-bundle.mjs');
  const v = verifyDist('dist', 'dev');
  console.log(`ℹ Pacote conferido: ${v.ok ? 'só fomo-dev' : 'FALHOU'} · URLs ${v.urlsSupabase.join(',')} · produção ${v.urlProducao}`);
  if (!v.ok) process.exit(1); // nunca publica um Preview que não seja só fomo-dev
  try {
    const res = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/build-beacon`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({
        commit: process.env.VERCEL_GIT_COMMIT_SHA, vercelEnv: process.env.VERCEL_ENV, branch: process.env.VERCEL_GIT_COMMIT_REF,
        deploymentUrl: process.env.VERCEL_URL, branchUrl: process.env.VERCEL_BRANCH_URL, deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
        bundle: { arquivos: v.arquivos, urlsSupabase: v.urlsSupabase, chavesPublicaveis: v.chavesPublicaveis, urlProducao: v.urlProducao, urlDev: v.urlDev, segredos: v.segredos, ok: v.ok },
      }),
      signal: AbortSignal.timeout(8000),
    });
    console.log(`ℹ Relatório do build enviado ao fomo-dev: HTTP ${res.status}`);
  } catch (e) {
    console.log(`ℹ Relatório do build não enviado (${e.message}); o build segue.`);
  }
}
process.exit(0);
