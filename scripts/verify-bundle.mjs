// Confere um build web (pasta dist) contra o alvo esperado:
//   node scripts/verify-bundle.mjs dist dev   → só o fomo-dev (URL e chave publicável), nada de produção
//   node scripts/verify-bundle.mjs dist prod  → só produção, nada do fomo-dev
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEV, PROD_REF } from './supabase-target.mjs';

/** Analisa a pasta do build e diz se ela bate com o alvo ('dev' ou 'prod'). Sem efeitos colaterais. */
export function verifyDist(dir = 'dist', target = 'dev') {
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(js|html|json)$/.test(f) && files.push(p); } };
walk(dir);
const all = files.map((f) => readFileSync(f, 'utf8')).join('\n');
const count = (re) => (all.match(re) ?? []).length;
const urls = [...new Set(all.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/g) ?? [])];
const keys = [...new Set(all.match(/sb_publishable_[A-Za-z0-9_-]+/g) ?? [])];
const r = {
  alvo: target, arquivos: files.length, urlsSupabase: urls, chavesPublicaveis: keys,
  urlProducao: count(new RegExp(`https://${PROD_REF}\\.supabase\\.co`, 'g')),
  urlDev: count(new RegExp(`https://${DEV.ref}\\.supabase\\.co`, 'g')),
  segredos: count(/sb_secret_[A-Za-z0-9]{8,}|service_role"\s*:\s*"ey|SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["']ey/g),
};
const ok = target === 'dev'
  ? r.urlProducao === 0 && r.urlDev > 0 && urls.length === 1 && keys.length === 1 && keys[0] === DEV.publishableKey && r.segredos === 0
  : r.urlDev === 0 && r.urlProducao > 0 && urls.length === 1 && !keys.includes(DEV.publishableKey) && r.segredos === 0;
return { ...r, chavesPublicaveis: keys.map((k) => k.slice(0, 18) + '…'), ok };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [, , dir = 'dist', target = 'dev'] = process.argv;
  const r = verifyDist(dir, target);
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}
