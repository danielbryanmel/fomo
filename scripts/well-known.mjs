// Links universais (iOS) e App Links (Android): os arquivos que provam que o domínio é do app.
// Só existem com as contas: APPLE_TEAM_ID (Apple Developer) e ANDROID_CERT_SHA256 (impressão digital do certificado
// de assinatura, gerado pela EAS / Google Play). Sem as variáveis, NADA é gerado — nunca um arquivo com valor falso.
//   APPLE_TEAM_ID=ABCDE12345 ANDROID_CERT_SHA256=AA:BB:... node scripts/well-known.mjs dist
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const BUNDLE_ID = 'app.fomo.mobile';
/** Caminhos que abrem no app (o resto do site continua no navegador). */
export const APP_PATHS = ['/venue/*', '/event/*', '/convite/*', '/u/*', '/post/*'];

export function appleAssociation(teamId) {
  if (!/^[A-Z0-9]{10}$/.test(teamId ?? '')) return null;
  return { applinks: { details: [{ appIDs: [`${teamId}.${BUNDLE_ID}`], components: APP_PATHS.map((p) => ({ '/': p })) }] } };
}

export function androidAssetLinks(fingerprints) {
  const fps = String(fingerprints ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!fps.length || !fps.every((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f))) return null;
  return [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: BUNDLE_ID, sha256_cert_fingerprints: fps } }];
}

export function writeWellKnown(dir, env = process.env) {
  const out = [];
  const apple = appleAssociation(env.APPLE_TEAM_ID);
  const android = androidAssetLinks(env.ANDROID_CERT_SHA256);
  if (apple || android) mkdirSync(join(dir, '.well-known'), { recursive: true });
  if (apple) { writeFileSync(join(dir, '.well-known', 'apple-app-site-association'), JSON.stringify(apple)); out.push('apple-app-site-association'); }
  if (android) { writeFileSync(join(dir, '.well-known', 'assetlinks.json'), JSON.stringify(android)); out.push('assetlinks.json'); }
  return out;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const made = writeWellKnown(process.argv[2] ?? 'dist');
  console.log(made.length ? `ℹ Links universais: ${made.join(', ')}` : 'ℹ Links universais: sem APPLE_TEAM_ID/ANDROID_CERT_SHA256, nada gerado');
}
