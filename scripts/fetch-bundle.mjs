// Baixa o pacote web publicado (index.html + todos os JS alcançáveis) e procura marcadores.
// uso: node scripts/fetch-bundle.mjs verificacao/alvo.json pasta
// alvo.json: { "url": "...", "presentes": ["texto", ...], "ausentes": ["texto", ...] }
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [, , alvoPath, dir] = process.argv;
const alvo = JSON.parse(readFileSync(alvoPath, 'utf8'));
mkdirSync(dir, { recursive: true });
const base = new URL(alvo.url);
const seen = new Set();
const queue = ['/'];
let all = '';
while (queue.length) {
  const path = queue.shift();
  if (seen.has(path)) continue;
  seen.add(path);
  const res = await fetch(new URL(path, base), { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) { console.log('falhou', path, res.status); continue; }
  const text = await res.text();
  all += '\n' + text;
  writeFileSync(join(dir, (path === '/' ? 'index.html' : path.replace(/[^a-zA-Z0-9._-]/g, '_'))), text);
  for (const m of text.matchAll(/\/?_expo\/static\/js\/[a-zA-Z0-9/_.-]+\.js/g)) {
    const p = m[0].startsWith('/') ? m[0] : '/' + m[0];
    if (!seen.has(p)) queue.push(p);
  }
}
const rel = { url: alvo.url, arquivos: seen.size, presentes: {}, ausentes: {} };
for (const s of alvo.presentes ?? []) rel.presentes[s] = all.split(s).length - 1;
for (const s of alvo.ausentes ?? []) rel.ausentes[s] = all.split(s).length - 1;
console.log(JSON.stringify(rel, null, 1));
const ok = Object.values(rel.presentes).every((n) => n > 0) && Object.values(rel.ausentes).every((n) => n === 0) && seen.size > 3;
console.log(ok ? 'MARCADORES OK' : 'MARCADORES FALHARAM');
process.exit(ok ? 0 : 1);
