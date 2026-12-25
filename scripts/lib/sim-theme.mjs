// Imprime o tema que o app decidiria na abertura (usado por scripts/tema-nativo.test.mjs com rn-sim.mjs).
globalThis.localStorage = { m: new Map(JSON.parse(process.env.SIM_STORE ?? '[]')), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
const t = await import(new URL('src/theme/tokens.ts', `file://${process.cwd()}/`).href);
const p = await import(new URL('src/theme/palette.ts', `file://${process.cwd()}/`).href);
console.log(JSON.stringify({ mode: t.nativeMode, bg: t.colors.background, light: t.colors.background === p.lightColors.background, night: t.nightColors.background === p.darkColors.background }));
