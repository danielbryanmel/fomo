// Verifica um passo com retratos que vigiam TODAS as chaves da release (mesmo SQL do pré-voo):
// verifyCompact do passo + nenhuma chave vigiada fora do passo mudou. Uso: node scripts/verify-step.mjs antes.json depois.json passo.expected.json
import { readFileSync } from 'node:fs';
import { verifyCompact } from './schema-diff.mjs';
const [b, a, e] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')));
const unwrap = (x) => x.compact ?? x;
const before = unwrap(b), after = unwrap(a);
const v = verifyCompact(before, after, e);
const others = Object.keys(before.codes).filter((k) => !e.keys.includes(k) && before.codes[k] !== after.codes[k]);
const out = { passo: e.step, arquivo: e.migration, ok: v.ok && others.length === 0, objetos: v.objects, restoIgual: !v.restChanged,
  chavesDoPassoConferidas: e.keys.length, divergencias: v.mismatched, outrasChavesMudaram: others };
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);
