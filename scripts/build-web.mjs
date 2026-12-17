// Build web da Vercel (e local): escolhe o Supabase pelo ambiente, confere (check-env) e exporta.
import { spawnSync } from 'node:child_process';
import { buildCommit, resolveSupabaseEnv } from './supabase-target.mjs';

const { forced, ...sb } = resolveSupabaseEnv(process.env);
for (const [k, v] of Object.entries(sb)) {
  if (v) process.env[k] = v;
  else delete process.env[k];
}
process.env.EXPO_PUBLIC_BUILD_COMMIT = buildCommit(process.env);
if (forced) console.log(`ℹ Supabase deste build: ${forced} — as variáveis da Vercel deste ambiente foram ignoradas.`);

await import('./check-env.mjs'); // encerra o processo com erro se algo estiver errado

const r = spawnSync('npx', ['expo', 'export', '--platform', 'web'], { stdio: 'inherit', env: process.env });
process.exit(r.status ?? 1);
