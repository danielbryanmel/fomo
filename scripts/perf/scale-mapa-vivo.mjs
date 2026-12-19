// Uso: com o PostgreSQL 17 de teste da suíte rodando (porta 54317): node scripts/perf/scale-mapa-vivo.mjs <lugares> <relatos>
// Escala do mapa vivo no PostgreSQL 17 real (banco de teste local, depois da suíte): lugares x10..x70, relatos e check-ins.
import pg from 'pg';
const c = new pg.Client({ host: '/tmp', port: 54317, user: 'postgres', database: 'postgres' });
await c.connect();
const q = (s, p) => c.query(s, p);
const cat = (await q(`select id from event_categories limit 1`)).rows[0].id;
const users = (await q(`select id from profiles where not is_demo limit 50`)).rows.map((r) => r.id);
const NV = Number(process.argv[2] ?? 5000), NE = Math.round(NV * 0.3), NR = Number(process.argv[3] ?? 60000);
await q(`insert into venues (name, kind, neighborhood, address, latitude, longitude, is_active)
  select 'Lugar ' || g, (array['bar','balada','samba','casa_de_show','pub'])[1 + g % 5], 'Bairro ' || (g % 90), 'rua ' || g,
         -23.75 + random() * 0.35, -46.85 + random() * 0.40, g % 20 <> 0 from generate_series(1, $1) g`, [NV]);
await q(`insert into events (title, category_id, starts_at, ends_at, latitude, longitude, status, venue_id)
  select 'Noite', $1, now() - interval '2 hours', now() + interval '4 hours', v.latitude, v.longitude, 'approved', v.id
  from (select * from venues where name like 'Lugar %' and is_active order by random() limit $2) v`, [cat, NE]);
await q(`insert into live_reports (user_id, event_id, crowd, vibe, queue, created_at)
  select ($1::uuid[])[1 + (g % array_length($1::uuid[], 1))], e.id, 1 + (g % 4), 'bom', 'curta', now() - (random() * interval '5 hours')
  from generate_series(1, $2) g join lateral (select id from events where title = 'Noite' and venue_id is not null offset (g % $3) limit 1) e on true`, [users, NR, NE]);
await q('analyze');
const counts = (await q(`select (select count(*) from venues) v, (select count(*) from events) e, (select count(*) from live_reports) r`)).rows[0];
const time = async (label, sql) => {
  const ms = [];
  let size = 0;
  for (let i = 0; i < 5; i++) { const t = performance.now(); const r = await q(sql); ms.push(performance.now() - t); size = JSON.stringify(r.rows[0]).length; }
  ms.sort((a, b) => a - b);
  console.log(`${label}: mediana ${ms[2].toFixed(0)} ms, pior ${ms[4].toFixed(0)} ms, ${(size / 1024).toFixed(0)} KB`);
};
console.log(JSON.stringify(counts));
await time('Grande SP, 150 lugares', `select venues_live_in_bounds(-23.40, -23.75, -46.45, -46.85, -23.56, -46.69, null, null, 150) j`);
await time('bairro (zoom 15)', `select venues_live_in_bounds(-23.55, -23.57, -46.68, -46.70, -23.56, -46.69, null, null, 150) j`);
await time('Grande SP + chip', `select venues_live_in_bounds(-23.40, -23.75, -46.45, -46.85, -23.56, -46.69, 'samba', null, 150) j`);
await time('Grande SP + busca', `select venues_live_in_bounds(-23.40, -23.75, -46.45, -46.85, -23.56, -46.69, null, 'bairro 1', 150) j`);
await c.end();
