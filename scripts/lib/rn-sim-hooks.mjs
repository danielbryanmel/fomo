// Simulação mínima do app instalado no Node, só para módulos de tema (sem UI): troca 'react-native' por um stub
// com Platform.OS/Appearance vindos do ambiente, ignora o polyfill do expo-sqlite (o localStorage é o do teste),
// resolve imports relativos sem extensão para .ts e escolhe X.native.ts quando a plataforma não é web — como o Metro.
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const OS = process.env.SIM_OS ?? 'ios';
const SCHEME = process.env.SIM_SCHEME ?? 'null';
const RN = `export const Platform = { OS: ${JSON.stringify(OS)}, select: (o) => o[${JSON.stringify(OS)}] ?? o.default };
export const Appearance = { getColorScheme: () => ${SCHEME === 'null' ? 'null' : JSON.stringify(SCHEME)} };`;

export async function resolve(spec, ctx, next) {
  if (spec === 'react-native') return { url: `data:text/javascript,${encodeURIComponent(RN)}`, shortCircuit: true };
  if (spec === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true };
  if ((spec.startsWith('./') || spec.startsWith('../')) && !/\.[cm]?[jt]s$/.test(spec) && ctx.parentURL?.startsWith('file:')) {
    const base = fileURLToPath(new URL(spec, ctx.parentURL));
    for (const c of OS === 'web' ? [`${base}.ts`] : [`${base}.native.ts`, `${base}.ts`]) {
      if (existsSync(c)) return { url: pathToFileURL(c).href, shortCircuit: true };
    }
  }
  return next(spec, ctx);
}
