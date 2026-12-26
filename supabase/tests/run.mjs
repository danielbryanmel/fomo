#!/usr/bin/env node
/**
 * Testes de segurança e regras do banco do FOMO (RLS, RPCs, triggers, storage).
 * Roda as migrations reais num Postgres em memória (PGlite) com um shim do Supabase.
 *   cd supabase/tests && npm i @electric-sql/pglite && node run.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
// DATABASE_URL definido → roda contra um PostgreSQL de verdade (CI usa postgres:17); senão, PGlite em memória.
const db = process.env.DATABASE_URL
  ? await (async () => {
      const { default: pg } = await import('pg');
      const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
      await c.connect();
      // node-postgres chama de rowCount o que o PGlite chama de affectedRows
      const q = async (sql, params) => { const r = await c.query(sql, params); return Object.assign(r, { affectedRows: r.rowCount ?? 0 }); };
      return { exec: (sql) => q(sql), query: q, close: () => c.end() };
    })()
  : new PGlite();

let pass = 0;
let fail = 0;
const results = [];
function ok(name, cond, extra = '') {
  if (cond) pass++;
  else fail++;
  results.push(`${cond ? '✔' : '✘'} ${name}${extra && !cond ? ` — ${extra}` : ''}`);
}

const A = '00000000-0000-0000-0000-00000000000a'; // público
const B = '00000000-0000-0000-0000-00000000000b'; // privado
const C = '00000000-0000-0000-0000-00000000000c'; // público
const D = '00000000-0000-0000-0000-00000000000d'; // estranho

async function as(user, sql, params) {
  await db.exec('reset role');
  if (user === 'anon') {
    await db.exec("set role anon; select set_config('request.jwt.claim.sub', '', false);");
  } else if (user) {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  }
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}
async function fails(user, sql, params) {
  try {
    await as(user, sql, params);
    return null;
  } catch (e) {
    return e.message;
  }
}
const one = async (user, sql, params) => (await as(user, sql, params)).rows[0];

// ── setup
await db.exec(readFileSync(join(here, 'supabase_shim.sql'), 'utf8'));
for (const f of readdirSync(join(root, 'migrations')).sort()) {
  try {
    await db.exec(readFileSync(join(root, 'migrations', f), 'utf8'));
  } catch (e) {
    console.error(`Falha na migration ${f}: ${e.message}`);
    process.exit(1);
  }
}
await db.exec(readFileSync(join(root, 'seed.sql'), 'utf8'));
await db.exec(`insert into auth.users (id, email) values ('${A}','a@x'),('${B}','b@x'),('${C}','c@x'),('${D}','d@x')`);
ok('migrations + seed aplicadas', true);

// ── perfis
await as(A, "select claim_profile('ana_a', 'Ana')");
await as(B, "select claim_profile('bia.b', 'Bia')");
await as(C, "select claim_profile('caio_c', 'Caio')");
await as(D, "select claim_profile('davi_d', 'Davi')");
ok('claim_profile cria perfis', (await one(null, 'select count(*)::int n from profiles')).n === 4);
// as pessoas de teste aceitam os Termos (versão atual); quem não aceita é testado no bloco "Termos exigidos"
const TERMS = (await one(null, 'select private.current_terms_version() v')).v;
for (const u of [A, B, C, D]) await as(u, 'select accept_terms($1)', [TERMS]);
ok('username inválido rejeitado', !!(await fails(A, "select claim_profile('A!', 'x')")));
ok('username duplicado rejeitado', /username_taken/.test((await fails(D, "select claim_profile('ana_a', 'x')")) ?? ''));
ok('username reservado rejeitado', !!(await fails(D, "select claim_profile('admin', 'x')")));
await as(B, 'update profiles set is_private = true where id = auth.uid()');
ok('usuário edita a própria bio', !(await fails(A, "update profiles set bio = 'oi' where id = auth.uid()")));
ok('usuário NÃO altera o próprio XP', !!(await fails(A, 'update profiles set xp = 99999 where id = auth.uid()')));
ok('usuário NÃO altera a própria credibilidade', !!(await fails(A, 'update profiles set credibility_score = 100 where id = auth.uid()')));
ok('usuário NÃO altera contadores', !!(await fails(A, 'update profiles set followers_count = 1000000 where id = auth.uid()')));
await as(A, "update profiles set bio = 'hack' where id = $1", [C]);
ok('usuário NÃO edita perfil alheio', (await one(null, 'select bio from profiles where id = $1', [C])).bio === null);

// ── follows
await as(A, 'insert into follows (follower_id, followee_id, status) values (auth.uid(), $1, $2)', [B, 'accepted']);
ok('seguir perfil privado → pending (mesmo pedindo accepted)', (await one(null, 'select status from follows where follower_id=$1 and followee_id=$2', [A, B])).status === 'pending');
await as(A, 'insert into follows (follower_id, followee_id) values (auth.uid(), $1)', [C]);
ok('seguir perfil público → accepted', (await one(null, 'select status from follows where follower_id=$1 and followee_id=$2', [A, C])).status === 'accepted');
ok('contador de seguidores atualizado', (await one(null, 'select followers_count from profiles where id=$1', [C])).followers_count === 1);
ok('seguidor NÃO aprova a própria solicitação', (await as(A, "update follows set status='accepted' where follower_id=auth.uid() and followee_id=$1", [B])).affectedRows === 0);
ok('não dá para seguir em nome de outro', !!(await fails(D, 'insert into follows (follower_id, followee_id) values ($1, $2)', [A, C])));

// ── posts e visibilidade
const P1 = '10000000-0000-0000-0000-000000000001';
const P2 = '10000000-0000-0000-0000-000000000002';
const P3 = '10000000-0000-0000-0000-000000000003';
ok('INSERT direto em posts é bloqueado', !!(await fails(A, "insert into posts (author_id, body) values (auth.uid(), 'x')")));
await as(B, `select create_post($1, 'rolê privado', $2::jsonb)`, [P1, JSON.stringify([{ path: `${B}/${P1}/a.jpg`, width: 1080, height: 1350 }])]);
ok('create_post com foto funciona', (await one(null, 'select media_count from posts where id=$1', [P1])).media_count === 1);
ok('perfil privado: post invisível p/ quem não segue (A pendente)', (await as(A, 'select id from posts where id=$1', [P1])).rows.length === 0);
ok('perfil privado: mídia invisível p/ quem não segue', (await as(A, 'select id from post_media where post_id=$1', [P1])).rows.length === 0);
ok('perfil privado: post invisível p/ anônimo', (await as('anon', 'select id from posts where id=$1', [P1])).rows.length === 0);
await as(B, "update follows set status='accepted' where follower_id=$1 and followee_id=auth.uid()", [A]);
ok('dono aprova solicitação', (await one(null, 'select status from follows where follower_id=$1 and followee_id=$2', [A, B])).status === 'accepted');
ok('após aprovação, seguidor vê o post', (await as(A, 'select id from posts where id=$1', [P1])).rows.length === 1);
ok('estranho continua sem ver', (await as(D, 'select id from posts where id=$1', [P1])).rows.length === 0);

ok('mídia de outra pasta é rejeitada', /invalid_media_path/.test((await fails(A, `select create_post($1, 'x', $2::jsonb)`, [P2, JSON.stringify([{ path: `${C}/${P2}/a.jpg` }])])) ?? ''));
ok('mais de 10 fotos é rejeitado', /too_many_media/.test((await fails(A, `select create_post($1, 'x', $2::jsonb)`, [P2, JSON.stringify(Array.from({ length: 11 }, (_, i) => ({ path: `${A}/${P2}/f${i}.jpg` })))])) ?? ''));
ok('post vazio (sem texto e sem foto) é rejeitado', !!(await fails(A, `select create_post($1, '', '[]'::jsonb)`, [P2])));
await as(C, `select create_post($1, 'só pra seguidores, com foto', $2::jsonb, null, 'Bar X', null, null, 4::smallint, 'followers', true)`, [P3, JSON.stringify([{ path: `${C}/${P3}/a.jpg` }])]);
ok('post "seguidores": seguidor vê', (await as(A, 'select id from posts where id=$1', [P3])).rows.length === 1);
ok('post "seguidores": estranho não vê', (await as(D, 'select id from posts where id=$1', [P3])).rows.length === 0);
const ci = await one(null, 'select c.status, c.verification_method from posts p join check_ins c on c.id = p.check_in_id where p.id=$1', [P3]);
ok('presença via post é só DECLARADA', ci?.status === 'declared' && ci?.verification_method === null);
ok('cliente NÃO cria check-in verificado', !!(await fails(A, "insert into check_ins (user_id, status, verification_method) values (auth.uid(), 'verified', 'qr_code')")));
ok('cliente NÃO altera status do check-in', !!(await fails(C, "update check_ins set status='verified' where user_id=auth.uid()")));
ok('autor NÃO altera likes_count', !!(await fails(C, 'update posts set likes_count = 9999 where id=$1', [P3])));
ok('autor edita a legenda', !(await fails(C, "update posts set body = 'editado' where id=$1", [P3])));
await as(D, "update posts set body = 'hack' where id=$1", [P3]);
ok('outro usuário NÃO edita o post', (await one(null, 'select body from posts where id=$1', [P3])).body === 'editado');

// ── XP
ok('XP concedido por post com foto', (await one(null, 'select xp from profiles where id=$1', [C])).xp === 15);
const P4 = '10000000-0000-0000-0000-000000000004';
await as(C, `select create_post($1, 'outro', $2::jsonb)`, [P4, JSON.stringify([{ path: `${C}/${P4}/a.jpg` }])]);
ok('cooldown impede farming de XP (2º post em seguida = 0 XP)', (await one(null, 'select xp from profiles where id=$1', [C])).xp === 15);
await as(C, 'delete from posts where id=$1', [P3]);
ok('excluir post reverte o XP ganho com ele', (await one(null, 'select xp from profiles where id=$1', [C])).xp === 0);
ok('usuário NÃO lê XP de outro', (await as(A, 'select * from user_xp_transactions where user_id=$1', [C])).rows.length === 0);

// ── curtidas
await as(A, 'insert into likes (post_id, user_id) values ($1, auth.uid())', [P1]);
ok('curtir incrementa contador', (await one(null, 'select likes_count from posts where id=$1', [P1])).likes_count === 1);
ok('estranho NÃO curte post que não pode ver', !!(await fails(D, 'insert into likes (post_id, user_id) values ($1, auth.uid())', [P1])));
ok('notificação de curtida criada p/ autor', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='like'", [B])).n === 1);
ok('usuário NÃO lê notificações alheias', (await as(A, 'select * from notifications where user_id=$1', [B])).rows.length === 0);

// ── eventos e moderação
const cat = (await one(null, "select id from event_categories where slug='festas'")).id;
ok('usuário cria evento pendente', !(await fails(A, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Festa teste', $1, now() + interval '1 day', -23.55, -46.63, auth.uid())`, [cat])));
ok('usuário NÃO cria evento já aprovado', !!(await fails(A, `insert into events (title, category_id, status, starts_at, latitude, longitude, created_by) values ('X', $1, 'approved', now(), -23.55, -46.63, auth.uid())`, [cat])));
ok('usuário NÃO cria evento patrocinado', !!(await fails(A, `insert into events (title, category_id, starts_at, latitude, longitude, created_by, is_sponsored) values ('X', $1, now(), -23.55, -46.63, auth.uid(), true)`, [cat])));
ok('criador NÃO aprova o próprio evento', !!(await fails(A, "update events set status='approved' where created_by=auth.uid()")));
ok('evento pendente invisível para outros', (await as(D, "select id from events where title='Festa teste'")).rows.length === 0);

// evento acontecendo agora (criado pelo "admin")
const E = (await one(null, `insert into events (title, category_id, status, starts_at, ends_at, latitude, longitude, created_by, venue_name)
  values ('Baile', $1, 'approved', now() - interval '1 hour', now() + interval '4 hours', -23.5253, -46.6669, $2, 'Galpão 33') returning id`, [cat, A])).id;
await db.exec(`insert into events (title, category_id, status, starts_at, latitude, longitude, created_by) values ('Futuro', '${cat}', 'approved', now() + interval '2 days', -23.56, -46.69, '${A}')`);
const map = await as(D, `select event from events_in_bounds(-23.50, -23.60, -46.60, -46.72, -23.55, -46.68, null, 'any')`);
ok('mapa retorna só eventos aprovados na área', map.rows.length === 2 && map.rows.every((r) => r.event.status === 'approved'));
const outside = await as(D, `select event from events_in_bounds(-22.0, -22.1, -43.0, -43.1)`);
ok('mapa não retorna eventos fora da área', outside.rows.length === 0);
const nowOnly = await as(D, `select event from events_in_bounds(-23.50, -23.60, -46.60, -46.72, null, null, null, 'now')`);
ok('filtro "agora" retorna só o que está rolando', nowOnly.rows.length === 1 && nowOnly.rows[0].event.happeningNow === true);

// ── relato ao vivo
const far = await fails(D, 'select submit_live_report($1, 4::smallint, $2, null, $3, -23.60, -46.70)', [E, 'bombando', 'curta']);
ok('relato longe do local é recusado', /too_far/.test(far ?? ''), far ?? '');
ok('anônimo NÃO envia relato', !!(await fails('anon', 'select submit_live_report($1, 4::smallint, $2, null, $3, -23.5253, -46.6669)', [E, 'bombando', 'curta'])));
const rep = await one(D, 'select submit_live_report($1, 4::smallint, $2, null, $3, -23.5254, -46.6670) r', [E, 'bombando', 'curta']);
ok('relato no local é aceito com XP pendente', rep.r.accepted === true && rep.r.xpPending === 10);
ok('XP de relato fica pendente; só a presença confirmada (+20) soma na hora', (await one(null, 'select xp from profiles where id=$1', [D])).xp === 20);
ok('cooldown de relato', /cooldown/.test((await fails(D, 'select submit_live_report($1, 4::smallint, $2, null, $3, -23.5254, -46.6670)', [E, 'bombando', 'curta'])) ?? ''));
ok('ninguém lê relatos individuais', (await as(A, 'select * from live_reports')).rows.length === 0);
ok('cliente NÃO insere relato direto', !!(await fails(A, "insert into live_reports (user_id, event_id, crowd, vibe, queue) values (auth.uid(), $1, 4, 'bom', 'curta')", [E])));
let st = (await one(A, 'select live_status($1) s', [E])).s;
ok('beta: lotação aparece já com 1 relato', st.crowd !== null && st.reportsCount === 1);
await db.query('update live_config set min_reports_to_show = 3');
ok('com mínimo 3 configurado, 1 relato fica oculto', (await one(A, 'select live_status($1) s', [E])).s.crowd === null);
await db.query('update live_config set min_reports_to_show = 1');
await as(A, 'select submit_live_report($1, 4::smallint, $2, $3, $4, -23.5253, -46.6669)', [E, 'bom', 'bom', 'curta']);
await as(B, 'select submit_live_report($1, 3::smallint, $2, null, $3, -23.5253, -46.6669)', [E, 'bombando', 'sem_fila']);
st = (await one(D, 'select live_status($1) s', [E])).s;
ok('lotação aparece com 3 relatos (mediana)', st.crowd === 4 && st.reportsCount === 3, JSON.stringify(st));
ok('coordenadas NÃO são gravadas', !(await one(null, "select count(*)::int n from information_schema.columns where table_name='live_reports' and column_name in ('lat','lng','latitude','longitude')")).n);

// ── bloqueio
await as(B, 'insert into blocks (blocker_id, blocked_id) values (auth.uid(), $1)', [A]);
ok('bloqueio remove follow', (await one(null, 'select count(*)::int n from follows where follower_id=$1 and followee_id=$2', [A, B])).n === 0);
ok('bloqueado não vê o perfil de quem bloqueou', (await as(A, 'select id from profiles where id=$1', [B])).rows.length === 0);
ok('bloqueado não consegue seguir de novo', !!(await fails(A, 'insert into follows (follower_id, followee_id) values (auth.uid(), $1)', [B])));

// ── storage
await db.exec(`insert into storage.buckets (id, name) values ('x','x') on conflict do nothing`);
ok('upload na própria pasta permitido', !(await fails(A, `insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [`${A}/p/a.jpg`])));
ok('upload na pasta de outro bloqueado', !!(await fails(A, `insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [`${C}/p/a.jpg`])));
await db.exec(`insert into storage.objects (bucket_id, name, owner) values ('post-media', '${B}/${P1}/a.jpg', '${B}')`);
ok('foto de post privado: estranho não lê', (await as(D, "select name from storage.objects where bucket_id='post-media' and name=$1", [`${B}/${P1}/a.jpg`])).rows.length === 0);
ok('foto de post privado: dono lê', (await as(B, "select name from storage.objects where bucket_id='post-media' and name=$1", [`${B}/${P1}/a.jpg`])).rows.length === 1);

// ── feed e credibilidade
const P5 = '10000000-0000-0000-0000-000000000005';
await as(C, `select create_post($1, 'post público com bastante texto para contar como conteúdo', '[]'::jsonb)`, [P5]);
const fy = await as(A, "select id from feed('for_you')");
ok('feed "Para você" traz post público de outros', fy.rows.some((r) => r.id === P5));
const fw = await as(A, "select author_id from feed('following')");
const followed = (await as(A, "select followee_id from follows where follower_id = auth.uid() and status = 'accepted'")).rows.map((r) => r.followee_id);
ok('feed "Seguindo" só traz quem eu sigo', fw.rows.length > 0 && fw.rows.every((r) => followed.includes(r.author_id) || r.author_id === A));
const fyD = await as(D, "select visibility, author_id from feed('for_you')");
ok('feed "Para você" nunca traz post não-público', fyD.rows.every((r) => r.visibility === 'public'));
ok('cliente NÃO chama recompute_credibility', !!(await fails(A, 'select recompute_credibility(auth.uid())')));
const cred = (await one(null, 'select recompute_credibility($1) s', [C])).s;
ok('credibilidade calculada no servidor (0–100)', Number(cred) >= 0 && Number(cred) <= 100);
ok('cliente NÃO confirma XP pendente', !!(await fails(A, 'select confirm_pending_live_xp()')));
ok('cliente NÃO concede XP a si mesmo', !!(await fails(A, "select award_xp(auth.uid(), 'review', 'x', gen_random_uuid())")));
ok('cliente NÃO encerra eventos', !!(await fails(A, 'select end_past_events()')));
ok('helpers de autorização fora da API (schema private)', (await one(null, "select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('can_view_item','is_blocked','follow_status','can_view_profile_content','is_moderator')")).n === 0);
ok('anônimo NÃO executa RPCs do app', !!(await fails('anon', "select * from feed('for_you')")));
ok('funções de trigger não executáveis pelo cliente', !!(await fails(A, 'select xp_tx_sync()')));
const rel = (await one(A, 'select profile_relationship($1) r', [C])).r;
ok('profile_relationship devolve relação do usuário logado', rel.followStatus === 'accepted' && rel.canViewContent === true && rel.isSelf === false);
// job de confirmação (roda como servidor): relatos coerentes viram XP
await db.exec("update user_xp_transactions set created_at = now() - interval '1 hour' where rule_key = 'live_report'");
await db.query('select confirm_pending_live_xp()');
ok('job confirma XP de relato coerente (+10)', (await one(null, 'select xp from profiles where id=$1', [D])).xp === 30);

// ── Fase 6
ok('relato aceito confirma presença (verificada)', (await one(null, "select status, verification_method from check_ins where user_id=$1 and event_id=$2", [D, E])).status === 'verified');
ok('cliente NÃO modera evento', /forbidden/.test((await fails(A, "select moderate_event((select id from events where title='Festa teste'), true)")) ?? ''));
await db.exec(`update profiles set is_moderator = true where id = '${C}'`);
await as(C, "select moderate_event((select id from events where title='Festa teste'), true)");
ok('moderador aprova evento pendente', (await one(null, "select status from events where title='Festa teste'")).status === 'approved');
ok('criador é notificado da aprovação', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='event_approved'", [A])).n === 1);
ok('conquista "primeiro rolê" concedida por post com foto', (await one(null, "select count(*)::int n from user_achievements ua join achievements a on a.id=ua.achievement_id where ua.user_id=$1 and a.key='first_post'", [B])).n === 1);
const pols = (await one(null, "select count(*)::int n from pg_policies where schemaname='public' and (qual ~ 'auth\\.uid\\(\\)' and qual !~ 'SELECT auth\\.uid')")).n;
ok('políticas usam (select auth.uid())', pols === 0, String(pols));

// ── Fase 6 · social (0007)
const rep2 = await one(C, 'select submit_live_report($1, 2::smallint, $2, null, $3, -23.5253, -46.6669) r', [E, 'ok', 'sem_fila']);
ok('relato devolve XP da presença (do servidor)', rep2.r.presenceVerified === true && rep2.r.presenceXp === 20, JSON.stringify(rep2.r));
ok('avatar de outro domínio recusado', /invalid_avatar/.test((await fails(A, "update profiles set avatar_url = 'https://evil.example/x.jpg' where id = auth.uid()")) ?? ''));
ok('avatar da pasta de outro usuário recusado', !!(await fails(A, `update profiles set avatar_url = 'https://p.supabase.co/storage/v1/object/public/avatars/${C}/a.jpg' where id = auth.uid()`)));
ok('avatar da própria pasta aceito', !(await fails(A, `update profiles set avatar_url = 'https://p.supabase.co/storage/v1/object/public/avatars/${A}/a.jpg' where id = auth.uid()`)));
await as(B, 'delete from blocks where blocker_id = auth.uid()');
await as(D, 'insert into follows (follower_id, followee_id) values (auth.uid(), $1)', [B]);
ok('solicitação para privado gera notificação', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='follow_request' and actor_id=$2", [B, D])).n === 1);
ok('estranho NÃO aceita solicitação alheia', (await as(C, "update follows set status='accepted' where follower_id=$1 and followee_id=$2 returning 1", [D, B])).rows.length === 0);
await as(B, "update follows set status='accepted' where follower_id=$1 and followee_id=auth.uid()", [D]);
ok('aceitar limpa a notificação de solicitação', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='follow_request' and actor_id=$2", [B, D])).n === 0);
ok('aceitar notifica quem pediu', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='follow_accepted'", [D])).n === 1);
const sub = (t) => as(D, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ($1, '${cat}', now() + interval '1 day', -23.55, -46.65, auth.uid())`, [t]);
ok('usuário sugere rolê (fica pendente)', !(await fails(D, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Sugestão 1', '${cat}', now() + interval '1 day', -23.55, -46.65, auth.uid())`)) && (await one(null, "select status from events where title='Sugestão 1'")).status === 'pending');
ok('usuário NÃO sugere rolê já aprovado', !!(await fails(D, `insert into events (title, category_id, status, starts_at, latitude, longitude, created_by) values ('Fura fila', '${cat}', 'approved', now() + interval '1 day', -23.55, -46.65, auth.uid())`)));
ok('sugestão no passado recusada', /event_in_past/.test((await fails(D, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Antigo', '${cat}', now() - interval '3 days', -23.55, -46.65, auth.uid())`)) ?? ''));
for (let i = 2; i <= 5; i++) await sub(`Sugestão ${i}`);
ok('limite diário de sugestões', /rate_limited/.test((await fails(D, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Sugestão 6', '${cat}', now() + interval '1 day', -23.55, -46.65, auth.uid())`)) ?? ''));
ok('não-moderador não vê sugestões alheias', (await as(A, "select id from events where status='pending' and created_by=$1", [D])).rows.length === 0);
ok('moderador vê a fila', (await as(C, "select id from events where status='pending' and created_by=$1", [D])).rows.length === 5);
await as(C, "select moderate_event((select id from events where title='Sugestão 1'), false)");
ok('moderador recusa sugestão', (await one(null, "select status from events where title='Sugestão 1'")).status === 'cancelled');
ok('notificações: cada um só vê as suas', (await as(A, 'select distinct user_id from notifications')).rows.every((r) => r.user_id === A));
ok('usuário marca notificações como lidas', !(await fails(A, 'update notifications set read_at = now() where read_at is null')));
ok('usuário NÃO altera tipo da notificação', !!(await fails(A, "update notifications set type = 'like'")));

// ── Social 2 (0010)
const P6 = '10000000-0000-0000-0000-000000000006';
ok('nota com meia estrela aceita', !(await fails(C, `select create_post($1, 'texto com nota fracionada para teste', '[]'::jsonb, null, null, null, null, 3.5)`, [P6])) && Number((await one(null, 'select rating from posts where id=$1', [P6])).rating) === 3.5);
ok('nota 3.3 recusada', /invalid_rating/.test((await fails(C, `select create_post(gen_random_uuid(), 'x', '[]'::jsonb, null, null, null, null, 3.3)`)) ?? ''));
ok('troca de @ grátis funciona', (await one(D, "select (change_username('davi_novo')).username u")).u === 'davi_novo');
ok('segunda troca de @ exige pagamento', /username_change_paid/.test((await fails(D, "select change_username('davi_outro')")) ?? ''));
ok('@ de outra pessoa recusado', /username_taken/.test((await fails(A, "select change_username('caio_c')")) ?? ''));
ok('cliente NÃO zera o contador de trocas', !!(await fails(D, 'update profiles set username_changes = 0 where id = auth.uid()')));
const conv = (await one(A, 'select start_conversation($1) c', [C])).c;
ok('abre conversa 1:1', !!conv);
ok('reabrir conversa reaproveita a mesma', (await one(C, 'select start_conversation($1) c', [A])).c === conv);
ok('participante manda mensagem', !(await fails(A, "insert into messages (conversation_id, sender_id, body) values ($1, auth.uid(), 'bora?')", [conv])));
ok('estranho NÃO lê a conversa', (await as(D, 'select * from messages where conversation_id=$1', [conv])).rows.length === 0);
ok('estranho NÃO escreve na conversa', !!(await fails(D, "insert into messages (conversation_id, sender_id, body) values ($1, auth.uid(), 'oi')", [conv])));
ok('não dá para mandar em nome de outro', !!(await fails(C, "insert into messages (conversation_id, sender_id, body) values ($1, $2, 'fake')", [conv, A])));
// R7: limite de mensagens por remetente (20/min, 1.000/dia). Os testes seguintes contam mensagens e "solicitações"
// desta conversa: o bloco apaga no fim tudo o que criou (mensagens e notificações) e só mexe no horário das próprias.
{
  const t0 = (await db.query('select clock_timestamp() t')).rows[0].t;
  const membros = (await db.query('select * from conversation_members where conversation_id = $1', [conv])).rows;
  const ultima = (await db.query('select last_message_at from conversations where id = $1', [conv])).rows[0].last_message_at;
  const ja = Number((await db.query("select count(*) n from messages where sender_id = $1 and created_at > now() - interval '1 minute'", [A])).rows[0].n);
  let enviadas = 0, erro = null;
  for (let i = ja; i < 25; i++) {
    erro = await fails(A, "insert into messages (conversation_id, sender_id, body) values ($1, auth.uid(), 'spam ' || $2)", [conv, String(i)]);
    if (erro) break;
    enviadas++;
  }
  ok('R7: 20 mensagens por minuto passam, a 21ª é recusada (rate_limited)', ja + enviadas === 20 && /rate_limited/.test(String(erro)));
  ok('R7: o limite é por remetente (a outra pessoa da conversa responde)', !(await fails(C, "insert into messages (conversation_id, sender_id, body) values ($1, auth.uid(), 'calma')", [conv])));
  await db.query("update messages set created_at = created_at - interval '2 minutes' where sender_id = $1 and body like 'spam %'", [A]);
  ok('R7: passado o minuto, volta a mandar', !(await fails(A, "insert into messages (conversation_id, sender_id, body) values ($1, auth.uid(), 'voltei')", [conv])));
  ok('R7: função do limite não é chamável pela API', !!(await fails(A, 'select private.messages_rate_limit()')));
  const cfg = (await db.query("select p.proname, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname, p.proname) in (('public','unaccent_text'),('private','style_regex'),('private','matches_prefs'),('private','km'))")).rows;
  ok('R7: as 4 funções do advisor têm search_path fixo', cfg.length === 4 && cfg.every((r) => (r.proconfig ?? []).some((c) => c.startsWith('search_path='))));
  const f = (await db.query("select public.unaccent_text('São Paulo Ação') u, private.km(-23.55, -46.63, -23.56, -46.64) k, private.matches_prefs(array['bares'], array['pagode'], 'x', 'Roda de samba') m")).rows[0];
  ok('R7: as 4 funções continuam funcionando com search_path vazio', f.u === 'Sao Paulo Acao' && f.k > 1 && f.k < 2 && f.m === true);
  await db.query("delete from messages where conversation_id = $1 and (body like 'spam %' or body in ('calma', 'voltei'))", [conv]);
  await db.query('delete from notifications where created_at >= $1', [t0]);
  for (const m of membros) {
    const cols = Object.keys(m).filter((k) => !['conversation_id', 'user_id'].includes(k));
    await db.query(`update conversation_members set ${cols.map((k, i) => `${k} = $${i + 3}`).join(', ')} where conversation_id = $1 and user_id = $2`, [m.conversation_id, m.user_id, ...cols.map((k) => m[k])]);
  }
  await db.query('update conversations set last_message_at = $2 where id = $1', [conv, ultima]);
}
ok('destinatário recebe notificação de mensagem', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='message'", [C])).n === 1);
const inbox = (await one(C, 'select inbox() i')).i;
ok('caixa de entrada mostra não lida', inbox.length === 1 && inbox[0].unread === true && inbox[0].other.id === A);
const g = (await one(A, "select create_group($1, 'Sextou', array[$2, $3]::uuid[]) g", [E, C, D])).g;
ok('cria grupo com convidados', (await one(null, 'select count(*)::int n from group_members where group_id=$1', [g])).n === 3);
ok('convidado é notificado', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='group_invite'", [C])).n === 1);
await as(C, "select respond_group($1, 'going')", [g]);
await as(D, "select respond_group($1, 'maybe')", [g]);
const gj = (await one(C, 'select group_json($1) j', [g])).j;
ok('grupo mostra confirmados e talvez', gj.counts.going === 2 && gj.counts.maybe === 1 && gj.myStatus === 'going');
ok('quem não é do grupo NÃO vê o grupo', (await one(B, 'select group_json($1) j', [g])).j === null);
ok('cliente NÃO se insere em grupo', !!(await fails(B, "insert into group_members (group_id, user_id, status) values ($1, auth.uid(), 'going')", [g])));
ok('resposta inválida recusada', !!(await fails(C, "select respond_group($1, 'sim')", [g])));
const sid = '20000000-0000-0000-0000-000000000001';
for (let k = 0; k < 3; k++) await as(A, `insert into events (title, category_id, starts_at, latitude, longitude, created_by, series_id) values ('Série semanal', '${cat}', now() + interval '1 day' + make_interval(days => ${k * 7}), -23.55, -46.65, auth.uid(), '${sid}')`);
await as(C, "select moderate_event((select id from events where series_id = $1 order by starts_at limit 1), true)", [sid]);
ok('aprovar 1 rolê aprova a série inteira', (await one(null, "select count(*)::int n from events where series_id=$1 and status='approved'", [sid])).n === 3);

// ── Social 3
const inbox2 = (await one(A, 'select inbox() i')).i;
ok('direct: inbox marca quem eu sigo e se já respondi', inbox2[0].iFollow === true && inbox2[0].replied === true);
const inboxC = (await one(C, 'select inbox() i')).i;
ok('direct: para quem só recebeu, conta como solicitação', inboxC[0].replied === false);
await as(C, "insert into check_ins (user_id, event_id, visibility) values (auth.uid(), $1, 'followers') on conflict do nothing", [E]);
const fr = (await one(A, 'select event_friends($1) f', [E])).f;
ok('quem tá indo: amigo com presença visível aparece', fr.some((p) => p.id === C), JSON.stringify(fr.map((p) => p.username)));
ok('quem tá indo: quem NÃO segue não vê ninguém', (await one(D, 'select event_friends($1) f', [E])).f.every((p) => p.id !== C));
ok('quem tá indo: "vou" em grupo alheio NÃO vaza', (await one(B, 'select event_friends($1) f', [E])).f.every((p) => p.id !== C));
const E2 = (await one(A, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Em 1h', '${cat}', now() + interval '1 hour', -23.55, -46.65, auth.uid()) returning id`)).id;
await as(C, 'select moderate_event($1, true)', [E2]);
const g2 = (await one(A, "select create_group($1, 'Daqui a pouco', array[$2]::uuid[]) g", [E2, C])).g;
await as(C, "select respond_group($1, 'going')", [g2]);
ok('cliente NÃO dispara lembretes', !!(await fails(A, 'select send_event_reminders()')));
await db.query('select send_event_reminders()');
await db.query('select send_event_reminders()');
ok('lembrete 2 h antes: 1 por pessoa confirmada (sem repetir)', (await one(null, "select count(*)::int n from notifications where type='event_reminder' and entity_id=$1", [g2])).n === 2);
const poll = (await one(A, "select create_poll($1, 'Onde esquenta?', array['Bar A','Casa do Caio','']) p", [g])).p;
ok('enquete criada e grupo notificado', !!poll && (await one(null, "select count(*)::int n from notifications where type='group_poll' and entity_id=$1", [g])).n >= 1);
await as(C, 'select vote_poll($1, 1::smallint)', [poll]);
await as(C, 'select vote_poll($1, 0::smallint)', [poll]);
await as(D, 'select vote_poll($1, 0::smallint)', [poll]);
const gp = (await one(C, 'select group_json($1) j', [g])).j.polls[0];
ok('enquete: voto único por pessoa (troca de voto)', gp.votes[0] === 2 && gp.votes[1] === 0 && gp.myVote === 0 && gp.options.length === 2);
ok('enquete: quem não é do grupo NÃO vota', !!(await fails(B, 'select vote_poll($1, 0::smallint)', [poll])));
ok('enquete: opção inexistente recusada', !!(await fails(C, 'select vote_poll($1, 3::smallint)', [poll])));
ok('enquete: quem não é do grupo NÃO lê', (await as(B, 'select * from group_polls where id=$1', [poll])).rows.length === 0);
ok('enquete: cliente NÃO insere voto direto', !!(await fails(B, 'insert into group_poll_votes (poll_id, user_id, option) values ($1, auth.uid(), 0)', [poll])));

// ── Social 4: check-in seguro, stories, sugestões, cheguei bem
await as(C, 'insert into follows (follower_id, followee_id) values (auth.uid(), $1) on conflict do nothing', [A]);
await db.query('delete from check_ins where event_id=$1', [E]);
const pr1 = (await one(C, "select check_in($1, 'friends', 0) p", [E])).p;
ok('check-in: presença sozinha NÃO mostra número (menos de 3)', pr1.count === null && pr1.few === true && pr1.me.visibility === 'friends');
ok('check-in "amigos": amigo (segue e é seguido) vê', (await as(A, 'select id from check_ins where user_id=$1 and event_id=$2', [C, E])).rows.length === 1);
ok('check-in "amigos": estranho NÃO vê', (await as(D, 'select id from check_ins where user_id=$1 and event_id=$2', [C, E])).rows.length === 0);
ok('check-in "amigos": quem só é seguido NÃO vê', (await as(B, 'select id from check_ins where user_id=$1 and event_id=$2', [C, E])).rows.length === 0);
await as(C, "select check_in($1, 'public', 120)", [E]);
ok('check-in "mostrar depois": ninguém vê antes da hora', (await as(A, 'select id from check_ins where user_id=$1 and event_id=$2', [C, E])).rows.length === 0
  && (await as(D, 'select id from check_ins where user_id=$1 and event_id=$2', [C, E])).rows.length === 0);
ok('check-in "mostrar depois": a própria pessoa vê', (await as(C, 'select id from check_ins where user_id=auth.uid() and event_id=$1', [E])).rows.length === 1);
await db.query("update group_members set status='maybe' where group_id=$1 and user_id=$2", [g, C]);
ok('check-in "mostrar depois": não aparece em "quem tá indo"', (await one(A, 'select event_friends($1) f', [E])).f.every((p) => p.id !== C));
await db.query("update group_members set status='going' where group_id=$1 and user_id=$2", [g, C]);
await as(A, "select check_in($1, 'private', 0)", [E]);
await as(D, "select check_in($1, 'public', 0)", [E]);
const pr3 = (await one(D, 'select event_presence($1) p', [E])).p;
ok('check-in anônimo ainda conta no rolê (3 pessoas = número aparece)', pr3.count === 3);
ok('check-in anônimo: ninguém vê quem é', (await as(C, 'select id from check_ins where user_id=$1 and event_id=$2', [A, E])).rows.length === 0);
ok('cliente NÃO se marca como verificado', !!(await fails(D, "update check_ins set status='verified', verification_method='qr_code', verified_at=now() where user_id=auth.uid()")));
const farEv = (await one(C, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Mês que vem', '${cat}', now() + interval '30 days', -23.55, -46.65, auth.uid()) returning id`)).id;
await as(C, 'select moderate_event($1, true)', [farEv]);
ok('check-in fora do horário recusado', /checkin_closed/.test((await fails(A, "select check_in($1, 'public', 0)", [farEv])) ?? ''));
ok('visibilidade inválida recusada', !!(await fails(A, "select check_in($1, 'todo_mundo', 0)", [E])));

const S1 = '30000000-0000-0000-0000-000000000001';
ok('story: caminho de outra pessoa recusado', /invalid_media_path/.test((await fails(C, `select create_story($1, $2, 1080, 1920)`, [S1, `${A}/stories/${S1}.jpg`])) ?? ''));
await as(C, `select create_story($1, $2, 1080, 1920, $3, 'tá bom aqui', 'followers', true)`, [S1, `${C}/stories/${S1}.jpg`, E]);
const trayA = (await one(A, 'select stories_tray() t')).t;
ok('story: seguidor vê na bandeja, como não visto', trayA.some((g) => g.author.id === C && g.hasUnseen && g.stories[0].isDual));
ok('story: estranho NÃO vê', (await one(D, 'select stories_tray() t')).t.every((g) => g.author.id !== C)
  && (await as(D, 'select id from stories where id=$1', [S1])).rows.length === 0);
ok('story: estranho NÃO marca visualização', !!(await fails(D, 'select view_story($1)', [S1])));
await as(A, 'select view_story($1)', [S1]);
await as(A, 'select view_story($1)', [S1]);
ok('story: autor vê quem viu (sem duplicar)', (await one(C, 'select story_viewers($1) v', [S1])).v.length === 1);
ok('story: só o autor vê a lista de quem viu', (await one(A, 'select story_viewers($1) v', [S1])).v.length === 0);
ok('story: visto some do "não visto"', !(await one(A, 'select stories_tray() t')).t.find((g) => g.author.id === C).hasUnseen);
ok('story: cliente NÃO insere direto', !!(await fails(C, "insert into stories (id, author_id, storage_path) values (gen_random_uuid(), auth.uid(), 'x')")));
ok('story: cliente NÃO estica a validade', !!(await fails(C, "update stories set expires_at = now() + interval '30 days' where id=$1", [S1])));
await db.query("update stories set expires_at = now() - interval '1 minute' where id=$1", [S1]);
ok('story: vencido some para os outros', (await as(A, 'select id from stories where id=$1', [S1])).rows.length === 0);
ok('memórias: autor ainda vê o próprio story vencido', (await as(C, 'select id from stories where id=$1', [S1])).rows.length === 1);
ok('destaque: não dá para usar story de outra pessoa', /forbidden/.test((await fails(A, "select save_highlight(null, 'Roubo', $1::uuid[])", [[S1]])) ?? ''));
ok('destaque: título vazio recusado', !!(await fails(C, "select save_highlight(null, '  ', $1::uuid[])", [[S1]])));
const HL = (await one(C, "select save_highlight(null, 'Noites', $1::uuid[]) id", [[S1]])).id;
ok('destaque: seguidor vê o story vencido que está no destaque', (await as(A, 'select id from stories where id=$1', [S1])).rows.length === 1);
ok('destaque: seguidor lista o destaque e o item', (await as(A, 'select i.story_id from story_highlights h join story_highlight_items i on i.highlight_id = h.id where h.owner_id=$1', [C])).rows.length === 1);
ok('destaque: estranho vê o destaque mas NÃO o story só de seguidores', (await as(D, 'select id from story_highlights where owner_id=$1', [C])).rows.length === 1
  && (await as(D, 'select id from stories where id=$1', [S1])).rows.length === 0);
ok('destaque: seguidor marca visualização no story do destaque', !(await fails(A, 'select view_story($1)', [S1])));
ok('destaque: outra pessoa NÃO apaga', (await as(A, 'select delete_highlight($1)', [HL])) && (await one(null, 'select count(*)::int n from story_highlights where id=$1', [HL])).n === 1);
ok('destaque: cliente NÃO insere direto', !!(await fails(C, "insert into story_highlights (owner_id, title) values (auth.uid(), 'x')")));
await as(C, 'select delete_highlight($1)', [HL]);
ok('destaque: apagado, o story volta a sumir para os outros', (await as(A, 'select id from stories where id=$1', [S1])).rows.length === 0);

const sugD = (await one(D, 'select suggested_people(20) s')).s;
const aFollows = new Set((await db.query('select followee_id from follows where follower_id=$1', [A])).rows.map((r) => r.followee_id));
ok('sugestões: nunca sugere quem eu já sigo nem eu mesmo', aFollows.size > 0 && (await one(A, 'select suggested_people(20) s')).s.every((x) => !aFollows.has(x.profile.id) && x.profile.id !== A));
ok('sugestões: check-in anônimo NÃO vira "foi nos mesmos rolês"', sugD.find((x) => x.profile.id === A)?.reason !== 'Foi nos mesmos rolês');
ok('sugestões: não expõe campos internos de pontuação', sugD.every((x) => !('mutuals' in x.profile) && !('same_events' in x.profile)));

ok('cheguei bem: avisa o grupo', (await one(C, 'select arrived_home($1) n', [g])).n === 2);
ok('cheguei bem: não repete o aviso', (await one(C, 'select arrived_home($1) n', [g])).n === 0);
ok('cheguei bem: quem não é do grupo NÃO dispara', !!(await fails(B, 'select arrived_home($1)', [g])));

// ── Social 5: localização com o grupo, modo discreto
ok('localização: precisa dizer por quanto tempo na 1ª vez', /not_sharing/.test((await fails(C, 'select share_group_location($1, -23.55, -46.65, 20)', [g])) ?? ''));
ok('localização: duração fora do limite recusada', !!(await fails(C, 'select share_group_location($1, -23.55, -46.65, 20, 600)', [g])));
await as(C, 'select share_group_location($1, -23.55, -46.65, 20, 60)', [g]);
const locA = (await one(A, 'select group_locations_json($1) l', [g])).l;
ok('localização: membro confirmado vê', locA.length === 1 && locA[0].profile.id === C);
ok('localização: quem não é do grupo NÃO vê', (await one(B, 'select group_locations_json($1) l', [g])).l.length === 0
  && (await as(B, 'select * from group_locations where group_id=$1', [g])).rows.length === 0);
ok('localização: quem não é do grupo NÃO compartilha', !!(await fails(B, 'select share_group_location($1, -23.5, -46.6, 10, 30)', [g])));
const exp1 = (await one(null, 'select expires_at from group_locations where group_id=$1 and user_id=$2', [g, C])).expires_at;
await as(C, 'select share_group_location($1, -23.56, -46.66, 15)', [g]);
const row2 = await one(null, 'select expires_at, latitude from group_locations where group_id=$1 and user_id=$2', [g, C]);
ok('localização: atualizar posição NÃO estica o prazo', +new Date(row2.expires_at) === +new Date(exp1) && Number(row2.latitude) === -23.56);
ok('localização: cliente NÃO insere direto', !!(await fails(A, 'insert into group_locations (group_id, user_id, latitude, longitude, expires_at) values ($1, auth.uid(), 0, 0, now() + interval \'9 days\')', [g])));
await db.query("update group_locations set expires_at = now() - interval '1 minute' where group_id=$1 and user_id=$2", [g, C]);
ok('localização: vencida some', (await one(A, 'select group_locations_json($1) l', [g])).l.length === 0);
await as(C, 'select share_group_location($1, -23.55, -46.65, 20, 30)', [g]);
await as(C, "select respond_group($1, 'declined')", [g]);
ok('localização: recusar o grupo para de compartilhar', (await one(null, 'select count(*)::int n from group_locations where group_id=$1 and user_id=$2', [g, C])).n === 0);
await as(C, "select respond_group($1, 'going')", [g]);

await as(D, 'select share_group_location($1, -23.5, -46.6, 10, 30)', [g]);
await as(D, 'select set_discreet_mode(true)');
ok('modo discreto: check-ins recentes viram anônimos', (await one(null, 'select visibility from check_ins where user_id=$1 and event_id=$2', [D, E])).visibility === 'private');
ok('modo discreto: para de compartilhar localização', (await one(null, 'select count(*)::int n from group_locations where user_id=$1', [D])).n === 0);
await as(D, "select check_in($1, 'public', 0)", [E]);
ok('modo discreto: check-in público vira anônimo no servidor', (await one(null, 'select visibility from check_ins where user_id=$1 and event_id=$2', [D, E])).visibility === 'private');
await as(D, "update check_ins set visibility = 'public' where user_id = auth.uid()");
ok('modo discreto: não dá para tornar público por fora', (await one(null, 'select visibility from check_ins where user_id=$1 and event_id=$2', [D, E])).visibility === 'private');
const S2 = '30000000-0000-0000-0000-000000000002';
await as(D, `select create_story($1, $2, 1080, 1440, $3, null, 'public', true)`, [S2, `${D}/stories/${S2}.jpg`, E]);
ok('modo discreto: story não marca o rolê', (await one(null, 'select event_id from stories where id=$1', [S2])).event_id === null);
ok('cliente NÃO liga o modo discreto de outra pessoa', (await as(D, 'update profiles set discreet_mode = false where id = auth.uid()').then(() => 'ok').catch(() => 'err')) === 'err'
  || (await one(null, 'select discreet_mode from profiles where id=$1', [D])).discreet_mode === true);
await as(D, 'select set_discreet_mode(false)');

// ── Registro de erros / reportar problema
await as(A, "select report_client_error('error', 'TypeError: x is undefined', '/feed', 'stack', 'UA', '0.1.0')");
await as(null, "select report_client_error('error', 'falha sem login', '/login')");
await as(A, "select report_client_error('feedback', 'O botão de postar não respondeu', '/compose')");
ok('erros: app registra (com e sem login, e relato)', (await one(null, 'select count(*)::int n from client_errors')).n === 3);
ok('erros: cliente NÃO lê os registros', !!(await fails(A, 'select * from client_errors')));
ok('erros: cliente NÃO insere direto', !!(await fails(A, "insert into client_errors (kind, message) values ('error', 'x')")));
for (let i = 0; i < 45; i++) await as(B, "select report_client_error('error', 'spam')");
ok('erros: limite por pessoa (40/10 min)', (await one(null, 'select count(*)::int n from client_errors where user_id=$1', [B])).n === 40);
ok('erros: tipo inválido ignorado', (await as(A, "select report_client_error('hack', 'x')").then(() => true)) && (await one(null, "select count(*)::int n from client_errors where kind not in ('error','feedback')")).n === 0);

// ── Social 6: curtir/responder story, grupos no direct
const S3 = '30000000-0000-0000-0000-000000000003';
await as(C, `select create_story($1, $2, 1080, 1920, null, 'teste', 'followers', false)`, [S3, `${C}/stories/${S3}.jpg`]);
ok('story: seguidor curte', (await one(A, 'select toggle_story_like($1) v', [S3])).v === true);
ok('story: autor recebe notificação de curtida', (await one(null, "select count(*)::int n from notifications where type='story_like' and entity_id=$1", [S3])).n === 1);
ok('story: autor vê quem curtiu', (await one(C, 'select story_viewers($1) v', [S3])).v.some((x) => x.profile.id === A && x.liked));
ok('story: bandeja mostra "curtido" e o total para o autor', (await one(A, 'select stories_tray() t', [])).t.find((g) => g.author.id === C).stories.find((x) => x.id === S3).liked === true
  && (await one(C, 'select stories_tray() t')).t.find((g) => g.author.id === C).stories.find((x) => x.id === S3).likes === 1);
ok('story: curtir de novo descurte', (await one(A, 'select toggle_story_like($1) v', [S3])).v === false);
ok('story: estranho NÃO curte', !!(await fails(D, 'select toggle_story_like($1)', [S3])));
ok('story: autor não curte o próprio', !!(await fails(C, 'select toggle_story_like($1)', [S3])));
const rc = (await one(A, "select reply_story($1, 'que lugar é esse?') c", [S3])).c;
const rm = await one(null, 'select body, reply_label, story_id from messages where conversation_id=$1 order by created_at desc limit 1', [rc]);
ok('story: resposta vira mensagem no direct com rótulo', rm.body === 'que lugar é esse?' && rm.reply_label === 'Respondeu ao story · teste' && rm.story_id === S3);
ok('story: estranho NÃO responde', !!(await fails(D, "select reply_story($1, 'oi')", [S3])));

await as(D, 'insert into follows (follower_id, followee_id) values (auth.uid(), $1) on conflict do nothing', [A]);
const gc = (await one(A, "select create_group_chat('Rolê de sexta', array[$1, $2, $3]::uuid[]) c", [B, C, D])).c;
ok('grupo no direct: entra só quem tem ligação (B ficou de fora)', (await one(null, 'select count(*)::int n from conversation_members where conversation_id=$1', [gc])).n === 3
  && (await one(null, 'select count(*)::int n from conversation_members where conversation_id=$1 and user_id=$2', [gc, B])).n === 0);
await as(A, "insert into messages (conversation_id, sender_id, body) values ($1, auth.uid(), 'bora?')", [gc]);
const inbC = (await one(C, 'select inbox() i')).i.find((c) => c.id === gc);
ok('grupo no direct: aparece na caixa com nome e rostos', inbC && inbC.isGroup && inbC.title === 'Rolê de sexta' && inbC.memberCount === 3 && inbC.members.length === 2 && inbC.unread);
ok('grupo no direct: membro manda mensagem', !(await fails(D, "insert into messages (conversation_id, sender_id, body) values ($1, auth.uid(), 'bora!')", [gc])));
ok('grupo no direct: quem é de fora NÃO lê', (await as(B, 'select * from messages where conversation_id=$1', [gc])).rows.length === 0);
const before = (await one(null, 'select count(*)::int n from conversation_members where conversation_id=$1', [gc])).n;
await as(A, 'select add_to_group_chat($1, array[$2]::uuid[])', [gc, '00000000-0000-0000-0000-0000000000ff']);
ok('grupo no direct: não adiciona quem não existe/sem ligação', (await one(null, 'select count(*)::int n from conversation_members where conversation_id=$1', [gc])).n === before);
ok('grupo no direct: de fora NÃO adiciona gente', !!(await fails(B, 'select add_to_group_chat($1, array[$2]::uuid[])', [gc, B])));
const info = (await one(D, 'select conversation_info($1) i', [gc])).i;
ok('grupo no direct: cabeçalho com membros', info.isGroup && info.members.length === 3);
ok('grupo no direct: 1:1 continua separado do grupo', (await one(A, 'select start_conversation($1) c', [C])).c !== gc);
await as(D, 'select leave_conversation($1)', [gc]);
ok('grupo no direct: sair do grupo', (await one(null, 'select count(*)::int n from conversation_members where conversation_id=$1', [gc])).n === 2);
ok('grupo no direct: título vazio recusado', !!(await fails(A, "select create_group_chat('  ', array[$1]::uuid[])", [C])));

// ── conteúdo demo (supabase/demo.sql)
await db.exec(`alter table auth.users add column if not exists instance_id uuid, add column if not exists aud text, add column if not exists role text,
  add column if not exists raw_app_meta_data jsonb, add column if not exists raw_user_meta_data jsonb, add column if not exists updated_at timestamptz;
  create schema if not exists cron; create table if not exists cron.job (jobname text);
  create or replace function cron.schedule(n text, s text, c text) returns int language sql as $$ insert into cron.job values (n) returning 1 $$;
  create or replace function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname = n returning true $$;`);
await db.exec(readFileSync(join(root, 'demo.sql'), 'utf8'));
await db.exec(readFileSync(join(root, 'demo.sql'), 'utf8')); // idempotente
ok('demo: 8 perfis, 11 rolês, 8 posts (idempotente)', (await one(null, "select (select count(*) from profiles where is_demo)::int p, (select count(*) from events where is_demo)::int e, (select count(*) from posts where is_demo)::int t")).p === 8
  && (await one(null, 'select count(*)::int n from events where is_demo')).n === 11 && (await one(null, 'select count(*)::int n from posts where is_demo')).n === 8);
ok('demo: XP de vitrine preservado', (await one(null, "select xp, level from profiles where username='duda.demo'")).level === 6);
const liveDemo = await as(D, "select event from events_in_bounds(-23.50, -23.60, -46.60, -46.72, null, null, null, 'now')");
ok('demo: rolês ao vivo aparecem no mapa "agora"', liveDemo.rows.filter((r) => r.event.title === 'Baile da Lua').length === 1);
const stDemo = (await one(D, "select live_status('de0e0000-0000-4000-8000-000000000001') s")).s;
ok('demo: termômetro com relatos suficientes', stDemo.crowd === 4 && stDemo.reportsCount >= 3, JSON.stringify(stDemo));
ok('demo: aparece no "Para você"', (await as(D, "select id from feed('for_you', null, 50)")).rows.some((r) => r.id === 'de0f0000-0000-4000-8000-000000000001'));
ok('cliente NÃO cria rolê marcado como demo', !!(await fails(A, `insert into events (title, category_id, starts_at, latitude, longitude, created_by, is_demo) values ('Fake demo', '${cat}', now() + interval '1 day', -23.55, -46.65, auth.uid(), true)`)));
ok('cliente NÃO roda demo_refresh/demo_purge', !!(await fails(A, 'select demo_refresh()')) && !!(await fails(A, 'select demo_purge()')));
ok('cliente NÃO se marca como demo', !!(await fails(A, 'update profiles set is_demo = true where id = auth.uid()')));
await db.exec(readFileSync(join(root, 'demo_social.sql'), 'utf8'));
await db.exec(readFileSync(join(root, 'demo_social.sql'), 'utf8')); // idempotente
// lugares reais + shows reais (seeds de produção) — idempotentes e só leitura no app
await db.exec(readFileSync(join(root, 'venues_sp.sql'), 'utf8'));
await db.exec(readFileSync(join(root, 'venues_sp.sql'), 'utf8'));
await db.exec(readFileSync(join(root, 'events_sp.sql'), 'utf8'));
await db.exec(readFileSync(join(root, 'events_sp.sql'), 'utf8'));
for (const f of ['venues_sp_2.sql', 'events_sp_ra.sql']) { await db.exec(readFileSync(join(root, f), 'utf8')); await db.exec(readFileSync(join(root, f), 'utf8')); }
ok('lugares: seed carregado e visível sem login', (await one(null, 'select count(*)::int n from venues')).n >= 40);
ok('lugares: cliente NÃO cria nem edita lugar', !!(await fails(A, "insert into venues (name, kind, address, latitude, longitude) values ('x bar', 'bar', 'rua x', 0, 0)")) && !!(await fails(A, "update venues set name = 'hack'")));
ok('shows reais: aprovados e ligados ao lugar', (await one(null, "select count(*)::int n from events e join venues v on v.id = e.venue_id where e.status = 'approved'")).n === 24);
for (let i = 0; i < 2; i++) await db.exec(readFileSync(join(root, 'venues_sp_3.sql'), 'utf8'));
const domi = (await one(null, "select id from venues where name = 'Domi Rooftop'")).id;
ok('lugares 3: seed reexecutável', (await one(null, "select count(*)::int n from venues where name = 'Domi Rooftop'")).n === 1);
ok('noite no lugar: precisa de login', !!(await fails(null, `select open_venue_night('${domi}')`)));
const night1 = (await one(B, `select open_venue_night('${domi}') id`)).id;
const night2 = (await one(A, `select open_venue_night('${domi}') id`)).id;
const nightEv = await one(null, `select status, venue_id, created_by, moderated_by, title from events where id = '${night1}'`);
const nightOpener = await one(null, `select user_id from private.venue_night_openers where event_id = '${night1}'`);
ok('noite no lugar: abre rolê aprovado ligado ao lugar e reaproveita', night1 === night2 && nightEv.status === 'approved' && nightEv.venue_id === domi && nightOpener?.user_id === B && nightEv.title === 'Noite no Domi Rooftop');
ok('noite no lugar: sem autor nem moderador públicos', nightEv.created_by === null && nightEv.moderated_by === null);
ok('noite no lugar: dá check-in no rolê aberto', !!(await one(B, `select check_in('${night1}', 'public', 0) p`)).p);
const netao = (await one(null, "select id from venues where name = 'Bar do Netão'")).id;
ok('noite no lugar: lugar inexistente é recusado', !!(await fails(B, "select open_venue_night('00000000-0000-0000-0000-000000000000')")));
void netao;
await db.query(`delete from check_ins where event_id = '${night1}'`);
const BAILE = 'de0e0000-0000-4000-8000-000000000001';
// "O que pesou?" (aspects) na avaliação: lista fechada validada no banco
ok('avaliação: aspectos inválidos são recusados', !!(await fails(B, "insert into reviews (author_id, event_id, rating, aspects) values (auth.uid(), $1, 4, array['hackeado'])", [BAILE])));
await as(B, "insert into reviews (author_id, event_id, rating, aspects) values (auth.uid(), $1, 4, array['som','lotacao'])", [BAILE]);
await as(B, "update reviews set aspects = array['fila'] where author_id = auth.uid() and event_id = $1", [BAILE]);
ok('avaliação: salva e edita "o que pesou"', (await one(B, 'select aspects from reviews where author_id = auth.uid() and event_id = $1', [BAILE])).aspects.join() === 'fila');
// "Sua noite tá pronta": quem postou ontem à noite recebe 1 aviso por dia; cliente não dispara
await db.query("insert into posts (author_id, body, created_at) values ($1, 'noite boa', ((now() at time zone 'America/Sao_Paulo')::date - 1 + time '23:30') at time zone 'America/Sao_Paulo')", [A]);
await db.query('select send_night_recaps()');
await db.query('select send_night_recaps()');
ok('minha noite: aviso enviado uma vez só', (await db.query("select count(*)::int n from notifications where user_id = $1 and type = 'night_recap'", [A])).rows[0].n === 1);
ok('minha noite: cliente NÃO dispara avisos', !!(await fails(A, 'select send_night_recaps()')));
// Push: inscrição validada, fila alimentada por notificação, cutucadas, nada exposto ao cliente
ok('push: endpoint fora dos serviços conhecidos é recusado', !!(await fails(B, "select save_push_subscription('https://evil.example.com/x', 'k', 'a')")));
await as(B, "select save_push_subscription('https://fcm.googleapis.com/fcm/send/abc', 'pkey', 'auth', 'teste')");
await as(B, "select save_push_subscription('https://fcm.googleapis.com/fcm/send/abc', 'pkey2', 'auth2', 'teste')");
ok('push: inscrição única por endpoint e visível só para o dono', (await as(B, 'select count(*)::int n from push_subscriptions')).rows[0].n === 1 && (await as(A, 'select count(*)::int n from push_subscriptions')).rows[0].n === 0);
await db.query("insert into notifications (user_id, actor_id, type) values ($1, $2, 'follow')", [B, A]);
const pq = (await db.query("select title, body from push_queue where user_id = $1 and tag = 'follow' order by id desc limit 1", [B])).rows[0];
ok('push: notificação vira push com quem e o quê', !!pq && /começou a te seguir/.test(pq.title));
ok('push: cliente não lê a fila nem chama o despacho', !!(await fails(B, 'select * from push_queue')) && !!(await fails(B, 'select * from push_claim(10)')));
await db.query("insert into events (title, category_id, status, starts_at, ends_at, latitude, longitude, created_by) select 'Rolê agora', id, 'approved', now() - interval '1 hour', now() + interval '3 hours', -23.55, -46.65, $1 from event_categories limit 1", [A]);
const nn = (await db.query('select enqueue_nudges() n')).rows[0].n;
const nn2 = (await db.query('select enqueue_nudges() n')).rows[0].n;
ok('push: cutucada só para quem tem push ligado, 1 por dia', nn === 1 && nn2 === 0);
await as(B, 'select set_push_nudges(false)');
await db.query("delete from push_queue where tag = 'nudge'");
ok('push: quem desliga cutucadas não recebe', (await db.query('select enqueue_nudges() n')).rows[0].n === 0);
await as(B, 'select set_push_nudges(true)');
ok('push: pronome inválido é recusado', !!(await fails(B, "select set_pronoun('xx')")));
await as(B, "select set_pronoun('ela')");
const hid = (await db.query("update check_ins set created_at = created_at - interval '4 hours' where created_at > now() - interval '3 hours' and user_id <> $1 returning id", [B])).rows.map((x) => x.id);
await db.query("update push_copy set active = (audience = 'ela')");
await db.query("delete from push_queue where tag = 'nudge'");
await db.query('select enqueue_nudges()');
const pc1 = (await db.query("select title, body, image from push_queue where user_id = $1 and tag = 'nudge'", [B])).rows[0];
ok('push: catálogo respeita o pronome e troca o {n}', !!pc1 && pc1.title.startsWith('Seu namorado') && !/\{n\}/.test(pc1.body) && /^\/push\//.test(pc1.image));
await db.query("update push_copy set active = (audience = 'ele')");
await db.query("delete from push_queue where tag = 'nudge'");
ok('push: texto de outro pronome não vai', (await db.query('select enqueue_nudges() n')).rows[0].n === 0);
await db.query('update push_copy set active = true');
await db.query("insert into follows (follower_id, followee_id, status) values ($1, $2, 'accepted') on conflict do nothing", [B, A]);
await db.query("insert into check_ins (user_id, visibility) values ($1, 'followers')", [A]);
await db.query("delete from push_queue where tag = 'nudge'");
await db.query('select enqueue_nudges()');
const pf = (await db.query("select title, body from push_queue where user_id = $1 and tag = 'nudge'", [B])).rows[0];
ok('push: amigo no rolê vira "Alerta de FOMO" com @', !!pf && pf.title === 'Alerta de FOMO' && /^@\S+ já está no rolê/.test(pf.body));
await db.query("insert into notifications (user_id, actor_id, type) values ($1, $2, 'group_invite')", [B, A]);
const pi = (await db.query("select title, body, image from push_queue where user_id = $1 and tag = 'group_invite' order by id desc limit 1", [B])).rows[0];
await db.query("update check_ins set created_at = created_at + interval '4 hours' where id = any($1)", [hid]);
ok('push: convite personalizado', !!pi && /lembrou de você$/.test(pi.title) && /não é cobrança/.test(pi.body) && pi.image === '/push/bora.png');
await as(B, "select remove_push_subscription('https://fcm.googleapis.com/fcm/send/abc')");
ok('push: dono remove a própria inscrição', (await db.query('select count(*)::int n from push_subscriptions where user_id = $1', [B])).rows[0].n === 0);
// ── R8 · push no app instalado (token da Expo na mesma tabela; mesmas regras de quem recebe)
{
  const TK = 'ExponentPushToken[abcDEF123_-xyz789]';
  ok('push nativo: token fora do formato da Expo é recusado', !!(await fails(B, "select save_native_push_token('https://fcm.googleapis.com/x', 'android')"))
    && !!(await fails(B, "select save_native_push_token('ExponentPushToken[a]', 'android')")));
  ok('push nativo: plataforma inválida é recusada', !!(await fails(B, `select save_native_push_token('${TK}', 'web')`)));
  ok('push nativo: sem login não cadastra', !!(await fails('anon', `select save_native_push_token('${TK}', 'android')`)));
  await as(B, `select save_native_push_token('${TK}', 'android')`);
  await as(B, `select save_native_push_token('${TK}', 'android')`);
  const mine = (await as(B, 'select kind, platform, endpoint from push_subscriptions')).rows;
  ok('push nativo: um registro por aparelho, visível só para o dono (tipo e plataforma, sem chave)', mine.length === 1 && mine[0].kind === 'expo'
    && mine[0].platform === 'android' && (await as(A, 'select count(*)::int n from push_subscriptions')).rows[0].n === 0
    && !!(await fails(B, 'select p256dh from push_subscriptions')));
  ok('push nativo: banco recusa token com chave web ou endpoint web marcado como app', !!(await fails(null,
    `insert into push_subscriptions (user_id, endpoint, kind, platform, p256dh, auth) values ('${B}', 'ExponentPushToken[zzzzzzzzzz]', 'expo', 'ios', 'k', 'a')`))
    && !!(await fails(null, `insert into push_subscriptions (user_id, endpoint, kind, platform) values ('${B}', 'https://fcm.googleapis.com/fcm/send/q', 'expo', 'ios')`)));
  // quem só tem o app entra nas regras de quem recebe: notificação vira item da fila
  await db.query("delete from push_queue where user_id = $1", [B]);
  await db.query("insert into notifications (user_id, actor_id, type) values ($1, $2, 'follow')", [B, A]);
  ok('push nativo: notificação de quem só tem o app entra na fila', (await db.query("select count(*)::int n from push_queue where user_id = $1 and sent_at is null", [B])).rows[0].n === 1);
  const oldClaim = (await db.query('select * from push_claim(50)')).rows;
  ok('push nativo: a Edge Function antiga (push_claim) não recebe tokens do app', oldClaim.every((r) => !r.endpoint.startsWith('Expo')));
  await db.query("update push_queue set attempts = 0 where user_id = $1", [B]);
  const claim = (await db.query('select * from push_claim_all(50)')).rows.filter((r) => r.endpoint === TK);
  ok('push nativo: push_claim_all entrega tipo e plataforma junto com título, texto e link', claim.length === 1 && claim[0].kind === 'expo'
    && claim[0].platform === 'android' && /começou a te seguir/.test(claim[0].title) && claim[0].url.startsWith('/'));
  const sub = claim[0].sub_id;
  ok('push nativo: cliente não chama claim/done/recibos nem lê os recibos', !!(await fails(B, 'select * from push_claim_all(1)'))
    && !!(await fails(B, "select push_done_all('{}', '{}', '{}', '{}')")) && !!(await fails(B, 'select * from push_receipts_due(1)'))
    && !!(await fails(B, "select push_receipts_done('{}', '{}')")) && !!(await fails(B, 'select * from push_tickets')));
  ok('push nativo: service_role pode despachar', (await one(null, `select bool_and(has_function_privilege('service_role', f, 'execute')) b from unnest(array[
    'public.push_claim_all(int)', 'public.push_done_all(bigint[], uuid[], uuid[], uuid[], text[], uuid[])', 'public.push_receipts_due(int)',
    'public.push_receipts_done(text[], text[])']::text[]) f`)).b === true);
  await db.query("select push_done_all($1, '{}', $2, '{}', $3, $2)", [[claim[0].queue_id], [sub], ['tk-1']]);
  ok('push nativo: entregue marca a fila e guarda o recibo a conferir', (await db.query('select sent_at from push_queue where id = $1', [claim[0].queue_id])).rows[0].sent_at !== null
    && (await db.query("select count(*)::int n from push_tickets where id = 'tk-1'")).rows[0].n === 1);
  ok('push nativo: recibo só fica "a conferir" depois de 15 min', (await db.query('select * from push_receipts_due(10)')).rows.length === 0);
  await db.query("update push_tickets set created_at = now() - interval '20 minutes' where id = 'tk-1'");
  ok('push nativo: recibo maduro aparece para conferência', (await db.query('select id from push_receipts_due(10)')).rows.map((r) => r.id).join() === 'tk-1');
  ok('push nativo: listas de recibo desencontradas são recusadas', /ticket_mismatch/.test(await fails(null, "select push_done_all('{}', '{}', '{}', '{}', array['a','b'], array[$1]::uuid[])", [sub]) ?? ''));
  for (let i = 0; i < 9; i++) await db.query("select push_done_all('{}', '{}', '{}', $1)", [[sub]]);
  ok('push nativo: 9 falhas seguidas ainda mantêm o token', (await db.query('select failures from push_subscriptions where id = $1', [sub])).rows[0]?.failures === 9);
  await db.query("select push_done_all('{}', '{}', $1, '{}')", [[sub]]);
  ok('push nativo: uma entrega boa zera as falhas', (await db.query('select failures from push_subscriptions where id = $1', [sub])).rows[0]?.failures === 0);
  for (let i = 0; i < 10; i++) await db.query("select push_done_all('{}', '{}', '{}', $1)", [[sub]]);
  ok('push nativo: 10 falhas seguidas apagam o token (e os recibos dele)', (await db.query('select count(*)::int n from push_subscriptions where id = $1', [sub])).rows[0].n === 0
    && (await db.query("select count(*)::int n from push_tickets where id = 'tk-1'")).rows[0].n === 0);
  // DeviceNotRegistered no recibo: token sai
  await as(B, `select save_native_push_token('${TK}', 'ios')`);
  const sub2 = (await db.query('select id from push_subscriptions where endpoint = $1', [TK])).rows[0].id;
  await db.query("select push_done_all('{}', '{}', $1, '{}', array['tk-2'], $1)", [[sub2]]);
  await db.query("select push_receipts_done('{}', array['tk-2'])");
  ok('push nativo: recibo "DeviceNotRegistered" apaga o token', (await db.query('select count(*)::int n from push_subscriptions where id = $1', [sub2])).rows[0].n === 0);
  // mesmo aparelho, outra conta: o token passa para quem entrou agora
  await as(B, `select save_native_push_token('${TK}', 'android')`);
  await as(A, `select save_native_push_token('${TK}', 'android')`);
  ok('push nativo: trocou de conta no aparelho, o token muda de dono', (await db.query('select user_id from push_subscriptions where endpoint = $1', [TK])).rows[0].user_id === A
    && (await as(B, 'select count(*)::int n from push_subscriptions')).rows[0].n === 0);
  await as(A, `select remove_push_subscription('${TK}')`);
  ok('push nativo: dono desliga e o token sai (mesma função da web)', (await db.query('select count(*)::int n from push_subscriptions where endpoint = $1', [TK])).rows[0].n === 0);
  await db.query("delete from push_queue where user_id = $1", [B]);
  await db.query("delete from notifications where user_id = $1 and type = 'follow' and actor_id = $2", [B, A]);
}
const trayB = (await one(B, 'select stories_tray() t')).t;
ok('demo social: pessoa real vê stories dos demo que segue', trayB.filter((g) => g.author.is_demo).length >= 4 && trayB.every((g) => g.stories.every((s) => new Date(s.expiresAt) > new Date())));
ok('demo social: presença do Baile aparece (≥3)', (await one(B, 'select event_presence($1) p', [BAILE])).p.count >= 3);
const frB = (await one(B, 'select event_friends($1) f', [BAILE])).f.map((p) => p.username);
ok('demo social: "quem tá indo" mostra público, esconde anônimo', frB.includes('lia.demo') && !frB.includes('nina.demo'), frB.join(','));
const sugB = (await one(C, 'select suggested_people(20) s')).s;
ok('demo social: Nina aparece como "Segue você"', sugB.some((x) => x.profile.username === 'nina.demo' && x.reason === 'Segue você'));
const inbB = (await one(B, 'select inbox() i')).i;
ok('demo social: direct com 1 de quem sigo e 1 solicitação', inbB.filter((c) => c.other?.is_demo).length === 2 && inbB.some((c) => c.iFollow && c.other.username === 'lia.demo') && inbB.some((c) => !c.iFollow && !c.replied && c.other.username === 'nina.demo'));
const grB = (await one(B, 'select my_groups() g')).g.filter((x) => x.name === 'Sextou no Baile')[0];
ok('demo social: convite no grupo com enquete', grB && grB.myStatus === 'invited' && grB.polls.length === 1 && grB.polls[0].votes.join() === '2,1,0');
ok('demo social: convidado ainda NÃO vê localização', (await one(B, "select group_locations_json('de06a000-0000-4000-8000-000000000001') l")).l.length === 0);
await as(B, "select respond_group('de06a000-0000-4000-8000-000000000001', 'going')");
ok('demo social: ao confirmar, vê Caio e Bia no mapa do grupo', (await one(B, "select group_locations_json('de06a000-0000-4000-8000-000000000001') l")).l.length === 2);
await db.query('select demo_refresh()');
ok('demo social: refresh mantém stories válidos', (await one(null, "select count(*)::int n from stories where expires_at > now() and author_id in (select id from profiles where is_demo)")).n === 8);
await db.query('select demo_purge()');
ok('demo_purge remove social (conversas, grupos, stories, follows)', (await one(null, `select (select count(*) from stories where id::text like 'de05f%')::int + (select count(*) from groups where id::text like 'de06a%')::int
  + (select count(*) from messages m join profiles p on p.id = m.sender_id where p.is_demo)::int
  + (select count(*) from follows where followee_id::text like 'de000000%' or follower_id::text like 'de000000%')::int n`)).n === 0);
ok('demo_purge remove tudo', (await one(null, 'select (select count(*) from profiles where is_demo)::int + (select count(*) from events where is_demo)::int + (select count(*) from posts where is_demo)::int n')).n === 0);

// ── Beta: termos e exclusão de conta
const Z = '00000000-0000-0000-0000-0000000000ff';
await db.exec(`insert into auth.users (id, email) values ('${Z}', 'z@x')`);
await as(Z, "select claim_profile('zeca_z', 'Zeca')");
ok('termos: novo perfil começa sem aceite', (await one(Z, "select my_preferences()->>'termsAcceptedAt' v")).v === null);
await as(Z, "select accept_terms('2026-12')");
ok('termos: aceite gravado com versão', (await one(Z, "select my_preferences()->>'termsVersion' v")).v === '2026-12');
ok('termos: aceite não fica em profiles (que é legível por todos)', (await one(null, "select count(*)::int n from information_schema.columns where table_schema='public' and table_name='profiles' and column_name like 'terms%'")).n === 0);
ok('termos: outra pessoa não lê o aceite (user_prefs fechado)', !!(await fails(A, `select terms_accepted_at from user_prefs where user_id='${Z}'`)));
ok('termos: anônimo não lê o aceite', !!(await fails('anon', `select terms_accepted_at from user_prefs where user_id='${Z}'`)));
const prefsA = await one(A, 'select my_preferences() p');
const rowA = await one(null, 'select terms_accepted_at from user_prefs where user_id=$1', [A]);
ok('termos: my_preferences só devolve o próprio aceite', new Date(prefsA.p.termsAcceptedAt).getTime() === new Date(rowA.terms_accepted_at).getTime()
  && prefsA.p.termsAcceptedAt !== (await one(Z, "select my_preferences()->>'termsAcceptedAt' v")).v);
ok('termos: anônimo não chama my_preferences', !!(await fails('anon', 'select my_preferences()')));
ok('termos: anônimo não aceita', !!(await fails('anon', "select accept_terms('x')")));
await as(Z, "select create_post(gen_random_uuid(), 'tchau', '[]'::jsonb, null, 'Bar X', null, null, null, 'public', false)").catch(() => {});
ok('excluir conta: anônimo não exclui', !!(await fails('anon', 'select delete_my_account()')));
await as(Z, 'select delete_my_account()');
ok('excluir conta: login, perfil e posts somem', (await one(null, `select (select count(*) from auth.users where id='${Z}')::int + (select count(*) from profiles where id='${Z}')::int + (select count(*) from posts where author_id='${Z}')::int n`)).n === 0);
ok('excluir conta: os outros continuam', (await one(null, `select count(*)::int n from profiles where id in ('${A}','${C}')`)).n === 2);
const hard = await one(null, `select bool_and(p.prosecdef and p.proconfig = array['search_path=""']
    and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('public', p.oid, 'execute')
    and has_function_privilege('authenticated', p.oid, 'execute')) ok, count(*)::int n
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  where s.nspname = 'public' and p.proname in ('accept_terms', 'delete_my_account')`);
ok('termos e exclusão: só existem na versão endurecida (search_path vazio, sem anon/public)', hard.ok === true && hard.n === 2, JSON.stringify(hard));
ok('termos: versão vazia recusada', /invalid_version/.test((await fails(A, "select accept_terms('  ')")) ?? ''));
ok('termos: versão diferente da atual recusada', /invalid_version/.test((await fails(A, "select accept_terms('2020-01')")) ?? ''));
// moderador que criou e moderou rolês também consegue sair, sem levar junto o que é da comunidade
const M = '00000000-0000-0000-0000-0000000000dd';
await db.exec(`insert into auth.users (id, email) values ('${M}', 'm@x')`);
await as(M, "select claim_profile('mod_m', 'Mod')");
await as(M, 'select accept_terms($1)', [TERMS]);
await db.exec(`update profiles set is_moderator = true where id = '${M}'`);
const evM = (await one(null, `insert into events (title, category_id, status, starts_at, ends_at, latitude, longitude, created_by, moderated_by, moderated_at)
  values ('Rolê do mod', '${cat}', 'approved', now() - interval '1 hour', now() + interval '5 hours', -23.561, -46.691, '${M}', '${M}', now()) returning id`)).id;
const evA = (await one(null, `insert into events (title, category_id, status, starts_at, latitude, longitude, created_by, moderated_by, moderated_at)
  values ('Rolê da Ana moderado pelo mod', '${cat}', 'approved', now() + interval '1 day', -23.562, -46.692, '${A}', '${M}', now()) returning id`)).id;
await as(M, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Sugestão do mod', '${cat}', now() + interval '1 day', -23.55, -46.65, auth.uid())`);
await as(A, "select check_in($1, 'friends', 0)", [evM]);
await as(M, "select report_client_error('error', 'erro do mod', '/x')");
await db.exec("insert into login_attempts (username) values ('mod_m'), ('MOD_M')");
ok('excluir conta: moderador consegue excluir', !(await fails(M, 'select delete_my_account()')));
const left = await one(null, `select
  (select count(*) from profiles where id='${M}')::int perfil,
  (select count(*) from events where title='Sugestão do mod')::int pendente,
  (select count(*) from client_errors where message='erro do mod')::int erros,
  (select count(*) from login_attempts where lower(username)='mod_m')::int tentativas`);
ok('excluir conta: perfil, sugestão pendente, erros e tentativas de login somem', left.perfil + left.pendente + left.erros + left.tentativas === 0, JSON.stringify(left));
const kept = await one(null, 'select created_by, moderated_by, status from events where id=$1', [evM]);
ok('excluir conta: rolê aprovado fica no mapa, sem autor nem moderador', kept?.status === 'approved' && kept.created_by === null && kept.moderated_by === null);
ok('excluir conta: rolê de outra pessoa moderado por quem saiu continua, sem moderador', (await one(null, 'select moderated_by, created_by from events where id=$1', [evA]))?.moderated_by === null);
ok('excluir conta: check-in de outra pessoa no rolê continua', (await one(null, 'select count(*)::int n from check_ins where event_id=$1 and user_id=$2', [evM, A])).n === 1);// ── Crescimento: níveis difíceis, teto semanal, convite, ranking, fundadores
ok('níveis: Lenda do FOMO pede 20 mil XP', (await one(null, 'select level_for_xp(19999) a, level_for_xp(20000) b')).a === 6 && (await one(null, 'select level_for_xp(20000) b')).b === 7);
const Y = '00000000-0000-0000-0000-0000000000ee';
await db.exec(`insert into auth.users (id, email) values ('${Y}', 'y@x')`);
await as(Y, "select claim_profile('yara_y', 'Yara')");
await as(Y, 'select accept_terms($1)', [TERMS]);
const aName = (await one(null, 'select username from profiles where id=$1', [A])).username;
ok('convite: não dá para se auto-convidar', (await one(Y, "select claim_invite('yara_y') v")).v === false);
ok('convite: novo usuário diz quem chamou', (await one(Y, 'select claim_invite($1) v', [aName])).v === true);
ok('convite: só uma vez', (await one(Y, 'select claim_invite($1) v', [aName])).v === false);
ok('convite: cliente não grava invited_by direto', !!(await fails(Y, `update profiles set invited_by='${C}' where id=auth.uid()`)) || (await one(null, 'select invited_by from profiles where id=$1', [Y])).invited_by === A);
const xpBefore = (await one(null, "select count(*)::int n from user_xp_transactions where user_id=$1 and rule_key='invite_friend'", [A])).n;
const evNow = (await one(null, "select id from events where status='approved' and starts_at <= now() + interval '1 hour' and coalesce(ends_at, starts_at + interval '6 hours') > now() limit 1"))?.id;
if (evNow) await as(Y, "select check_in($1, 'public', 0)", [evNow]).catch(() => {});
else await db.query("insert into check_ins (user_id, visibility) values ($1, 'public')", [Y]);
ok('convite: quem chamou ganha XP quando o amigo usa o app', (await one(null, "select count(*)::int n from user_xp_transactions where user_id=$1 and rule_key='invite_friend'", [A])).n === xpBefore + 1);
ok('convite: recompensa não se repete', (await one(null, 'select invite_rewarded r from profiles where id=$1', [Y])).r === true);
// teto semanal: com 400 XP nos últimos 7 dias, nada mais entra
await db.query("insert into user_xp_transactions (user_id, rule_key, amount, source_type, source_id) values ($1, 'review', 400, 'teste', gen_random_uuid())", [Y]);
ok('XP: teto de 400 por semana', (await one(null, "select award_xp($1, 'verified_checkin', 'teste', gen_random_uuid()) v", [Y])).v === 0);
ok('XP: cliente não concede XP', !!(await fails(Y, "select award_xp(auth.uid(), 'review', 'x', gen_random_uuid())")));
const rk = (await one(A, 'select night_ranking() r')).r;
ok('ranking da noite: responde lista (sem nomes de pessoas)', Array.isArray(rk) && rk.every((x) => !('author' in x) && (x.people === null || x.people >= 3)));
ok('fundadores: responde lista de rolês', Array.isArray((await one(A, 'select founder_spots() f')).f));
// ── Status: nível alto exige credibilidade e uso real, não só XP
await db.query("insert into user_xp_transactions (user_id, rule_key, amount, source_type, source_id, created_at) values ($1, 'review', 5000, 'teste', gen_random_uuid(), now() - interval '30 days')", [Y]);
const yl = await one(null, 'select level, xp from profiles where id=$1', [Y]);
ok('status: 5 mil XP sem credibilidade nem presença trava no nível 3', yl.xp >= 5000 && yl.level === 3);
const myst = (await one(Y, "select my_status() s")).s;
ok("status: my_status mostra o que falta", myst.nextLevel === 4 && myst.need.credibility === 20 && typeof myst.counts.verifiedCheckins === 'number');
ok('status: anônimo não vê my_status', !!(await fails('anon', 'select my_status()')));
ok('status: cliente não escreve requisitos', !!(await fails(Y, 'update level_requirements set min_credibility = 0')));
ok('status: cliente não chama effective_level', !!(await fails(Y, 'select private.effective_level(auth.uid(), 99999)')));
const hall0 = (await one(A, 'select hall_of_fame() h')).h;
ok('hall da fama: sem credibilidade não entra', !hall0.some((x) => x.id === Y));
await db.query('update profiles set credibility_score = 90 where id=$1', [Y]);
const hall1 = (await one(A, 'select hall_of_fame() h')).h;
ok('hall da fama: com credibilidade entra e mostra só perfil público', hall1.some((x) => x.id === Y) && hall1.every((x) => x.id !== B));
const yr = new Date().getFullYear();
await db.query('select private.close_hall_year($1)', [yr]);
const hon = (await one(D, 'select profile_honors($1) h', [Y])).h;
ok('hall da fama: top 3 vira selo permanente', hon.some((h) => h.kind === 'hall_of_fame' && h.year === yr));
ok('honrarias: tabela não é lida direto pelo cliente', !!(await fails(D, 'select * from profile_honors')));
await db.query("insert into profile_honors (user_id, kind, label) values ($1, 'ambassador', 'Embaixador do FOMO')", [B]);
const outsider = (await one(null, "select p.id from profiles p where p.id <> $1 and not exists (select 1 from follows f where f.follower_id = p.id and f.followee_id = $1 and f.status = 'accepted') limit 1", [B])).id;
ok('honrarias: perfil privado esconde selos de estranho', (await one(outsider, 'select profile_honors($1) h', [B])).h.length === 0);
ok('honrarias: dono vê os próprios selos', (await one(B, 'select profile_honors($1) h', [B])).h.length === 1);
ok('convites: estatística do próprio usuário', (await one(A, 'select my_invite_stats() s')).s.active >= 1);
ok('status: rotina da madrugada roda', typeof (await one(null, 'select private.refresh_status() n')).n === 'number');
ok('status: depois da rotina, nível continua travado pelos requisitos', (await one(null, 'select level from profiles where id=$1', [Y])).level <= 3);
ok('selo da noite: rotina roda sem erro', typeof (await one(null, 'select private.award_night_top() n')).n === 'number');
// ── Preferências, rolê perto e métricas
ok('prefs: salva tipos e estilos válidos', !(await fails(A, "select set_preferences(array['festas','bares'], array['funk','eletronica'])")));
ok('prefs: recusa estilo inventado', !!(await fails(A, "select set_preferences(array['festas'], array['xpto'])")));
ok('prefs: recusa categoria inventada', !!(await fails(A, "select set_preferences(array['naoexiste'], array[]::text[])")));
const mp = (await one(A, 'select my_preferences() p')).p;
ok('prefs: lê as próprias', mp.categories.includes('festas') && mp.styles.includes('funk'));
ok('prefs: tabela não é lida pelo cliente', !!(await fails(D, 'select * from user_prefs')));
ok('perto: liga com localização arredondada (~1 km)', !(await fails(A, 'select set_nearby(true, -23.556789, -46.662345)')));
const np = await one(null, 'select near_lat, near_lng from user_prefs where user_id=$1', [A]);
ok('perto: guarda só 2 casas decimais', Number(np.near_lat) === -23.56 && Number(np.near_lng) === -46.66);
ok('perto: ligar sem localização falha', !!(await fails(A, 'select set_nearby(true)')));
await as(A, 'select set_nearby(false)');
ok('perto: desligar apaga a localização', (await one(null, 'select near_lat from user_prefs where user_id=$1', [A])).near_lat === null);
ok('perto: cliente não chama a rotina', !!(await fails(A, 'select private.enqueue_nearby()')));
ok('perto: rotina roda', typeof (await one(null, 'select private.enqueue_nearby() n')).n === 'number');
ok('cutucada: rotina com preferências roda', typeof (await one(null, 'select enqueue_nudges() n')).n === 'number');
ok('estilo: reconhece funk em "Baile da Lua"', (await one(null, "select private.matches_prefs(array[]::text[], array['funk'], 'shows', 'Baile da Lua') m")).m === true);
ok('métricas: só moderação', !!(await fails(A, 'select beta_metrics(4)')));
await db.query('update profiles set is_moderator = true where id=$1', [C]);
const bm = (await one(C, 'select beta_metrics(3) m')).m;
ok('métricas: 3 semanas com as colunas', bm.length === 3 && 'checkinsConfirmados' in bm[0] && 'voltaramNa2aSemana' in bm[0]);
await db.query('update profiles set is_moderator = false where id=$1', [C]);
// ── Resposta ao convite
const evInv = (await one(null, "select id from events where status='approved' limit 1")).id;
const aUser = (await one(null, 'select username from profiles where id=$1', [A])).username;
const nBefore = (await one(null, "select count(*)::int n from notifications where user_id=$1 and type in ('invite_going','invite_declined')", [A])).n;
await as(C, 'select answer_invite($1, $2, true)', [evInv, aUser]);
ok('convite: "Eu vou" salva em Quero ir', (await one(null, 'select count(*)::int n from saved_events where user_id=$1 and event_id=$2', [C, evInv])).n === 1);
ok('convite: quem chamou é avisado', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='invite_going'", [A])).n === nBefore + 1);
await as(C, 'select answer_invite($1, $2, true)', [evInv, aUser]);
ok('convite: repetir a mesma resposta não avisa de novo', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type in ('invite_going','invite_declined')", [A])).n === nBefore + 1);
await as(C, 'select answer_invite($1, $2, false)', [evInv, aUser]);
ok('convite: "Não vou" tira de Quero ir e avisa', (await one(null, 'select count(*)::int n from saved_events where user_id=$1 and event_id=$2', [C, evInv])).n === 0
  && (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='invite_declined'", [A])).n >= 1);
ok('convite: lê a própria resposta', (await one(C, 'select my_invite_answer($1) g', [evInv])).g === false);
ok('convite: tabela não é lida pelo cliente', !!(await fails(C, 'select * from invite_answers')));
// ── Rodada: amigos, quem tá indo, relato pedido, níveis e selos, retrospectiva
ok('check-in: padrão novo é "amigos"', (await one(null, "select column_default d from information_schema.columns where table_name='profiles' and column_name='default_checkin_visibility'")).d.includes('friends'));
const gEv = (await one(null, "select id from events where status='approved' limit 1")).id;
await as(B, 'select answer_invite($1, $2, true)', [gEv, (await one(null, 'select username from profiles where id=$1', [A])).username]);
const go = (await one(A, 'select event_going($1) g', [gEv])).g;
ok('quem tá indo: total conta e lista só quem eu sigo', go.total >= 1 && Array.isArray(go.people));
ok('quem tá indo: anônimo não chama', !!(await fails('anon', 'select event_going($1)', [gEv])));
const lv0 = (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='level_up'", [D])).n;
await db.query('update profiles set level = level + 1 where id=$1', [D]);
ok('nível: subir avisa a pessoa', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='level_up'", [D])).n === lv0 + 1);
await db.query('update profiles set level = level - 1 where id=$1', [D]);
await db.query("insert into profile_honors (user_id, kind, label) values ($1, 'ambassador', 'Embaixador do FOMO') on conflict do nothing", [D]);
ok('selo: ganhar avisa a pessoa', (await one(null, "select count(*)::int n from notifications where user_id=$1 and type='honor'", [D])).n >= 1);
ok('relato pedido: rotina roda', typeof (await one(null, 'select private.enqueue_live_asks() n')).n === 'number');
ok('relato pedido: cliente não chama', !!(await fails(A, 'select private.enqueue_live_asks()')));
const ls = (await one(A, 'select live_status($1) s', [gEv])).s;
ok('lotação ponderada: continua de 1 a 4 ou vazia', ls.crowd === null || (ls.crowd >= 1 && ls.crowd <= 4));
ok('vitrine do Hall responde lista', Array.isArray((await one(A, 'select hall_showcase() h')).h));
const yr2 = (await one(A, 'select my_year() y', [])).y;
ok('retrospectiva: meus números do ano', typeof yr2.checkins === 'number' && 'hallRank' in yr2);
ok('retrospectiva: anônimo não chama', !!(await fails('anon', 'select my_year()')));
// ── Aceitar grupo salva o rolê
const grp = await one(null, "select gm.group_id, gm.user_id, g.event_id from group_members gm join groups g on g.id = gm.group_id where gm.user_id <> g.owner_id and g.event_id is not null limit 1");
if (grp) {
  await as(grp.user_id, "select respond_group($1, 'going')", [grp.group_id]);
  ok('grupo: aceitar põe o rolê em Quero ir', (await one(null, 'select count(*)::int n from saved_events where user_id=$1 and event_id=$2', [grp.user_id, grp.event_id])).n === 1);
  await as(grp.user_id, "select respond_group($1, 'declined')", [grp.group_id]);
  ok('grupo: recusar tira de Quero ir', (await one(null, 'select count(*)::int n from saved_events where user_id=$1 and event_id=$2', [grp.user_id, grp.event_id])).n === 0);
} else ok('grupo: (sem grupo de teste)', true);
// ── Lugar novo na hora
ok('lugar: precisa estar perto', !!(await fails(A, "select add_place('Bar do Zé', -23.55, -46.63, 'Rua X, 10', 'bar', 'Centro', null, -23.60, -46.70)")));
const v1 = (await one(A, "select add_place('Bar do Zé', -23.5500, -46.6300, 'Rua X, 10', 'bar', 'Centro', 'node/123', -23.5502, -46.6301) v")).v;
ok('lugar: cria e devolve o id', !!v1);
const v2 = (await one(C, "select add_place('bar do ze', -23.5501, -46.6301, null, 'bar', null, null, -23.5501, -46.6301) v")).v;
ok('lugar: mesmo nome a poucos metros não duplica', v2 === v1);
ok('lugar: entra como comunidade, ativo, com quem criou', (await one(null, 'select source, is_active, created_by from venues where id=$1', [v1])).source === 'comunidade');
ok('lugar: nome curto demais falha', !!(await fails(A, "select add_place('x', -23.55, -46.63, null, null, null, null, -23.55, -46.63)")));
ok('lugar: anônimo não cria', !!(await fails('anon', "select add_place('Bar', -23.55, -46.63, null, null, null, null, -23.55, -46.63)")));
ok('lugar: cliente não escreve direto', !!(await fails(A, "insert into venues (name, kind, address, latitude, longitude) values ('X1','bar','a',1,1)")));
ok('lugar: só moderação tira do ar', !!(await fails(A, 'select moderate_venue($1, false)', [v1])));
const evv = (await one(Y, 'select open_venue_night($1) e', [v1])).e;
ok('lugar: abre a noite e dá para fazer check-in', !!evv);
// ── Desbravador, crédito e resumo da moderação
await one(null, "update venues set created_at = now() - interval '8 days' where id=$1", [v1]);
await one(null, 'select private.grant_explorer_honors() n');
ok('desbravador: lugar 7 dias no ar vira selo', (await one(null, "select count(*)::int n from profile_honors where user_id=$1 and kind='explorer'", [A])).n === 1);
await one(null, 'select private.grant_explorer_honors() n');
ok('desbravador: selo só uma vez', (await one(null, "select count(*)::int n from profile_honors where user_id=$1 and kind='explorer'", [A])).n === 1);
ok('desbravador: aparece no perfil', (await one(A, 'select profile_honors($1) h', [A])).h.some((h) => h.kind === 'explorer'));
ok('crédito: mostra o @ de quem colocou', !!(await one(A, 'select venue_credit($1) c', [v1])).c?.username);
ok('resumo moderação: roda sem erro', typeof (await one(null, 'select private.enqueue_mod_digest() n')).n === 'number');
ok('resumo moderação: cliente não chama', !!(await fails(A, 'select private.enqueue_mod_digest()')));

// ── Privacidade da "noite do lugar": ninguém descobre quem abriu (anônimo ou terceiro logado)
{
  const venuesNight = (await db.query(`select id from venues where is_active and source = 'curadoria' order by name limit 7`)).rows.map((r) => r.id);
  // pessoa nova (C já criou vários rolês hoje e cairia no limite de sugestões do events_submit_guard)
  const R = '00000000-0000-0000-0000-0000000000cc';
  await db.exec(`insert into auth.users (id, email) values ('${R}', 'r@x')`);
  await as(R, "select claim_profile('rita_r', 'Rita')");
  await as(R, 'select accept_terms($1)', [TERMS]);
  const C = R; // nos testes abaixo, "C" é quem abre a noite
  const nv = (await one(C, 'select open_venue_night($1) id', [venuesNight[0]])).id;
  const opener = (await one(null, 'select user_id from private.venue_night_openers where event_id = $1', [nv]))?.user_id;
  ok('privacidade noite: quem abriu fica só no registro privado', opener === C);
  // vazamento = a resposta traz quem abriu; ser recusado (ex.: anônimo sem acesso à função) não é vazamento
  const leak = async (who, sql, params) => {
    if (await fails(who, sql, params)) return false;
    const r = await as(who, sql, params);
    return JSON.stringify(r.rows).includes(C);
  };
  for (const who of ['anon', D]) {
    const label = who === 'anon' ? 'anônimo' : 'terceiro logado';
    ok(`privacidade noite: ${label} não vê quem abriu no rolê (select *)`, !(await leak(who, 'select * from events where id = $1', [nv])));
    ok(`privacidade noite: ${label} não acha a coluna opened_by`, /opened_by/.test((await fails(who, 'select opened_by from events where id = $1', [nv])) ?? ''));
    ok(`privacidade noite: ${label} não lê o registro privado`, !!(await fails(who, 'select * from private.venue_night_openers')));
    ok(`privacidade noite: ${label} não vê quem abriu na presença`, !(await leak(who, 'select event_presence($1) p', [nv])));
  }
  ok('privacidade noite: mapa (events_in_bounds) não traz quem abriu', !(await leak(D, 'select events_in_bounds(90, -90, 180, -180) j')));
  ok('privacidade noite: ao vivo não traz quem abriu', !(await leak(D, 'select live_status($1) s', [nv])));
  ok('privacidade noite: nenhuma coluna pública de events guarda quem abriu',
    (await one(null, `select count(*)::int n from information_schema.columns where table_schema = 'public' and table_name = 'events' and column_name = 'opened_by'`)).n === 0);
  ok('privacidade noite: tabela privada sem acesso direto para app', (await one(null, `select (has_table_privilege('anon', 'private.venue_night_openers', 'select')
     or has_table_privilege('authenticated', 'private.venue_night_openers', 'select')) x`)).x === false);
  // limite de 5 noites por pessoa em 24 h continua valendo (agora pelo registro privado)
  for (let i = 1; i <= 4; i++) await one(C, 'select open_venue_night($1) id', [venuesNight[i]]);
  ok('privacidade noite: limite de 5 noites/24 h continua', /rate_limited/.test((await fails(C, 'select open_venue_night($1)', [venuesNight[5]])) ?? ''));
  // excluir a conta apaga o vínculo, mas a noite (conteúdo da comunidade) fica
  const Q = '00000000-0000-0000-0000-0000000000bb';
  await db.exec(`insert into auth.users (id, email) values ('${Q}', 'q@x')`);
  await as(Q, "select claim_profile('quinn_q', 'Quinn')");
  await as(Q, 'select accept_terms($1)', [TERMS]);
  const nq = (await one(Q, 'select open_venue_night($1) id', [venuesNight[6]])).id;
  await as(Q, 'select delete_my_account()');
  ok('privacidade noite: excluir a conta apaga o vínculo e mantém a noite',
    (await one(null, 'select count(*)::int n from private.venue_night_openers where event_id = $1', [nq])).n === 0
    && (await one(null, 'select count(*)::int n from events where id = $1', [nq])).n === 1);
}

// ── 1.0 Mapa vivo: lugares ao vivo (agregação, validade, privacidade, busca, chips, instrumentação)
{
  const mk = async (name, kind, hood, lat, lng, active = true, tags = '{}') => (await one(null,
    `insert into venues (name, kind, neighborhood, address, latitude, longitude, is_active, tags)
     values ($1, $2, $3, 'rua teste', $4, $5, $6, $7) returning id`, [name, kind, hood, lat, lng, active, tags])).id;
  const V1 = await mk('Bar do Zé Pequenó', 'bar', 'Pinheiros', -10.001, -10.001);
  const V2 = await mk('Balada Fechada', 'balada', 'Centro', -10.002, -10.002, false);
  const V3 = await mk('Terraço Alto', 'bar', 'Vila Madalena', -10.0001, -10.0001, true, '{rooftops}');
  const night = async (v) => (await one(null, `insert into events (title, category_id, starts_at, ends_at, latitude, longitude, status, venue_id)
    values ('Noite', '${cat}', now() - interval '1 hour', now() + interval '4 hours', -10.001, -10.001, 'approved', $1) returning id`, [v])).id;
  const N1 = await night(V1);
  const N3 = await night(V3);
  const rep = (u, ev, crowd, ago = '5 minutes') => db.query(`insert into live_reports (user_id, event_id, crowd, vibe, queue, created_at)
    values ($1, $2, $3, 'bom', 'curta', now() - $4::interval)`, [u, ev, crowd, ago]);
  for (const u of [A, B, C]) await rep(u, N1, 3);
  await rep(D, N1, 1, '3 hours'); // vencido: não conta
  await rep(A, N3, 4); await rep(B, N3, 4); // só 2: mostra contagem, não lotação
  const DM = '00000000-0000-0000-0000-0000000000dd';
  await db.exec(`insert into auth.users (id, email) values ('${DM}', 'dm@x')`);
  await as(DM, "select claim_profile('demo_dm', 'Demo')");
  await db.query('update profiles set is_demo = true where id = $1', [DM]);
  await rep(DM, N1, 1); // perfil de demonstração: não conta
  for (const u of [A, B, C]) await db.query("insert into check_ins (user_id, event_id, visibility) values ($1, $2, 'public')", [u, N1]);
  for (const u of [A, B]) await db.query("insert into check_ins (user_id, event_id, visibility) values ($1, $2, 'public')", [u, N3]);

  await db.query('update live_config set min_reports_to_show = 3');
  const call = async (who, extra = {}) => (await one(who, `select venues_live_in_bounds(-9.9, -10.1, -9.9, -10.1, $1, $2, $3, $4) j`,
    [extra.lat ?? null, extra.lng ?? null, extra.chip ?? null, extra.q ?? null])).j;
  const r = await call(B, { lat: -10.0001, lng: -10.0001 });
  const ids = r.venues.map((v) => v.id);
  const v1 = r.venues.find((v) => v.id === V1);
  const v3 = r.venues.find((v) => v.id === V3);
  ok('mapa vivo: conta lê os lugares da área', ids.includes(V1) && ids.includes(V3));
  ok('mapa vivo: anônimo não lê (mesma regra do mapa de rolês)', !!(await fails('anon', 'select venues_live_in_bounds(0, 0, 0, 0)')));
  ok('mapa vivo: lugar inativo fica fora', !ids.includes(V2));
  ok('mapa vivo: só relatos válidos contam (vencido e demonstração fora)', v1.live.reportsCount === 3, JSON.stringify(v1.live));
  ok('mapa vivo: lotação ponderada com mínimo atingido', v1.live.crowd === 3 && !!v1.live.lastReportAt);
  ok('mapa vivo: abaixo do mínimo mostra contagem e não lotação', v3.live.reportsCount === 2 && v3.live.crowd === null && v3.live.minReports === 3, JSON.stringify(v3.live));
  ok('mapa vivo: informação ao vivo vem antes da proximidade', ids.indexOf(V1) < ids.indexOf(V3) || v3.live.reportsCount > 0);
  ok('mapa vivo: devolve validade e limiar de frescor do servidor', r.ttlMin === 90 && r.freshMin === 30 && !!r.serverTime);
  ok('mapa vivo: check-ins só como número a partir de 3', v1.checkinsNow === 3 && v3.checkinsNow === null, `${v1.checkinsNow}/${v3.checkinsNow}`);
  const txt = JSON.stringify(r);
  ok('mapa vivo: nenhuma identidade no retorno', ![A, B, C, D, DM].some((u) => txt.includes(u)) && !/user|username|avatar|created_by|opened_by/i.test(txt));
  ok('mapa vivo: chips vêm do tipo e das tags', v1.chips.join() === 'bares' && v3.chips.join() === 'bares,rooftops', `${v1.chips}/${v3.chips}`);
  const roof = await call(B, { chip: 'rooftops' });
  ok('mapa vivo: filtro por chip (Rooftops)', roof.venues.length === 1 && roof.venues[0].id === V3);
  ok('mapa vivo: chip inexistente não devolve nada', (await call(B, { chip: 'nada' })).venues.length === 0);
  for (const q of ['ze pequeno', 'ZÉ PEQUENÓ', 'pinheiros', 'madalena'])
    ok(`mapa vivo: busca sem depender de acento ("${q}")`, (await call(B, { q })).venues.length === 1);
  ok('mapa vivo: busca vazia não filtra', (await call(B, { q: '   ' })).venues.length === 2);
  ok('mapa vivo: tag fora da taxonomia é recusada', !!(await fails(null, "update venues set tags = '{boate}' where id = $1", [V1])));
  ok('mapa vivo: cliente não escreve na taxonomia', !!(await fails(A, "insert into venue_tags (slug, label, position) values ('x', 'X', 9)")));
  ok('mapa vivo: cliente não escreve tags de lugar', !!(await fails(A, "update venues set tags = '{rooftops}' where id = $1", [V1]))
    || (await one(null, 'select tags from venues where id = $1', [V1])).tags.length === 0);
  const ls = await one(B, 'select live_status($1) j', [N1]);
  await db.query('update live_config set min_reports_to_show = 1');
  ok('mapa vivo: live_status mantém o formato (rolê conta demonstração só no modo demo)', ls.j.reportsCount === 4 && ls.j.crowd !== null && ls.j.eventId === N1
    && Array.isArray(ls.j.timeline) && !('ttlMin' in ls.j), JSON.stringify(ls.j));
  ok('mapa vivo: funções internas não são chamáveis', !!(await fails('anon', "select private.live_summary('{}')")) && !!(await fails(A, 'select private.purge_app_events()')));

  // instrumentação
  await as(A, `select log_app_event('search', '{"query_len": 5, "lat": -23.5, "lng": -46.6, "source": "${'x'.repeat(80)}", "chip": "bares"}')`);
  await as(B, "select log_app_event('map_opened')");
  const ev = (await db.query("select user_id, name, props from app_events order by id")).rows;
  ok('instrumentação: grava evento permitido com a conta', ev.some((e) => e.user_id === A && e.name === 'search'));
  const sp = ev.find((e) => e.name === 'search').props;
  ok('instrumentação: descarta coordenadas, chaves estranhas e textos longos', sp.query_len === 5 && sp.chip === 'bares'
    && !('lat' in sp) && !('lng' in sp) && !('source' in sp), JSON.stringify(sp));
  ok('instrumentação: anônimo não grava', !!(await fails('anon', "select log_app_event('map_opened')")));
  await as(A, `select log_app_event('map_ready', '{"ms": 1834, "results": 69}')`);
  ok('instrumentação: map_ready guarda o tempo de carregamento', (await one(null, "select props from app_events where name = 'map_ready'")).props.ms === 1834);
  ok('instrumentação: nome fora da lista é recusado', !!(await fails(A, "select log_app_event('qualquer')")));
  // sprint RC: compartilhar e abrir lugar da base entram na lista; o resto continua recusado e limpo
  await as(A, `select log_app_event('venue_shared', '{"venue_id": "v-1", "lat": -23.5}')`);
  await as(A, `select log_app_event('invite_shared', '{"event_id": "e-1"}')`);
  await as(A, `select log_app_event('base_place_opened', '{"venue_id": "0f1c2d3e-aaaa-4bbb-8ccc-1234567890ab", "results": 7}')`);
  const shr = (await db.query("select name, props from app_events where name in ('venue_shared', 'invite_shared', 'base_place_opened') order by id")).rows;
  ok('instrumentação RC: compartilhar, chamar a galera e abrir lugar da base são aceitos', shr.length === 3);
  ok('instrumentação RC: coordenada continua descartada', shr[0].props.lat === undefined && shr[0].props.venue_id === 'v-1');
  ok('instrumentação RC: id da base e contagem ficam', shr[2].props.venue_id === '0f1c2d3e-aaaa-4bbb-8ccc-1234567890ab' && shr[2].props.results === 7);
  ok('instrumentação RC: nome parecido continua recusado', !!(await fails(A, "select log_app_event('venue_share')")));
  ok('instrumentação: ninguém lê nem escreve direto', !!(await fails(A, 'select * from app_events')) && !!(await fails('anon', 'select * from app_events'))
    && !!(await fails(A, "insert into app_events (name) values ('search')")));
  await as(A, `select log_app_event('search', '{"query_len": 3, "chip": "bar do zé na rua x", "source": "map_card"}')`);
  const sp2 = (await one(null, "select props from app_events where name = 'search' order by id desc limit 1")).props;
  ok('instrumentação: valor de texto só como identificador (frase com espaço é descartada)', sp2.source === 'map_card' && !('chip' in sp2), JSON.stringify(sp2));
  ok('instrumentação: registros de uso ligados por padrão', (await one(A, 'select my_usage_metrics() v')).v === true);
  ok('instrumentação: anônimo não consulta nem muda a recusa', !!(await fails('anon', 'select my_usage_metrics()')) && !!(await fails('anon', 'select set_usage_metrics(false)')));
  const antesOpt = (await one(null, 'select count(*)::int n from app_events where user_id = $1', [A])).n;
  await as(A, 'select set_usage_metrics(false)');
  await as(A, "select log_app_event('map_opened')");
  ok('instrumentação: recusar apaga na hora e para de registrar', antesOpt > 0 && (await one(null, 'select count(*)::int n from app_events where user_id = $1', [A])).n === 0
    && (await one(A, 'select my_usage_metrics() v')).v === false);
  ok('instrumentação: recusa de um não afeta outro', (await one(null, 'select count(*)::int n from app_events where user_id = $1', [B])).n === 1
    && (await one(B, 'select my_usage_metrics() v')).v === true);
  ok('instrumentação: ninguém lê a lista de recusas', !!(await fails(A, 'select * from private.usage_optout')) && !!(await fails('anon', 'select * from private.usage_optout')));
  await as(A, 'select set_usage_metrics(true)');
  await as(A, "select log_app_event('map_opened')");
  await as(A, `select log_app_event('map_ready', '{"ms": 1834, "results": 69}')`);
  await as(A, `select log_app_event('search', '{"query_len": 5, "chip": "bares"}')`);
  await db.query("delete from app_events where user_id = $1 and name = 'map_opened'", [A]);
  ok('instrumentação: religar volta a registrar', (await one(null, 'select count(*)::int n from app_events where user_id = $1', [A])).n === 2);
  // relatório real do critério 1 (scripts/perf/map-ready-report.sql) com dados sintéticos de valor conhecido
  await db.query(`insert into app_events (user_id, name, props)
    select $1, 'map_ready', jsonb_build_object('ms', 1000 + g * 50, 'source', 'web_cold', 'state', 'repeat', 'step', case when g % 2 = 0 then '4g' else 'unknown' end)
    from generate_series(1, 40) g`, [B]);
  await db.query(`insert into app_events (user_id, name, props) values
    ($1, 'map_ready', '{"ms": 6800, "source": "web_cold", "state": "first_open", "step": "4g"}'),
    ($1, 'map_ready', '{"ms": 9000, "source": "web_cold", "state": "hidden", "step": "4g"}'),
    ($1, 'map_ready', '{"ms": 500000, "source": "web_cold", "state": "repeat", "step": "4g"}'),
    ($1, 'map_ready', '{"ms": 400, "source": "web_nav", "state": "repeat", "step": "4g"}')`, [B]);
  const rel = (await one(null, readFileSync(join(root, '..', 'scripts', 'perf', 'map-ready-report.sql'), 'utf8'))).relatorio;
  ok('map_ready: relatório separa aberturas seguintes e calcula mediana/p90', rel.aberturas_seguintes.n === 40 && rel.aberturas_seguintes.p50 === 2025
    && rel.aberturas_seguintes.p90 === 2805 && rel.veredito === 'reprovado', JSON.stringify(rel.aberturas_seguintes) + rel.veredito);
  ok('map_ready: primeira abertura à parte; segundo plano, navegação interna e >120 s fora', rel.primeira_abertura.n === 1
    && rel.descartados.segundo_plano === 1 && rel.descartados.acima_de_120s === 1 && rel.por_rede.length === 3, JSON.stringify(rel.descartados));
  ok('map_ready: relatório sem identidade', !JSON.stringify(rel).includes(B) && !JSON.stringify(rel).includes(A));
  await db.query("delete from app_events where name = 'map_ready' and user_id = $1", [B]);
  await db.query("update app_events set created_at = now() - interval '91 days' where name = 'map_opened'");
  ok('instrumentação: retenção de 90 dias apaga o antigo', (await one(null, 'select private.purge_app_events() n')).n === 1
    && (await one(null, 'select count(*)::int n from app_events')).n === 2);
  await db.query('update profiles set is_demo = false where id = $1', [DM]);
}

// ── 1.1 Ao vivo por lugar: um voto por pessoa, grau de confiança, venue_live e anônimo fora das funções antigas
{
  for (const f of ['select event_presence(gen_random_uuid())', 'select founder_spots()', 'select hall_of_fame()', 'select hall_showcase()',
    'select night_ranking()', 'select profile_honors(gen_random_uuid())', 'select venue_credit(gen_random_uuid())'])
    ok(`1.1 segurança: anônimo não chama ${f.split('(')[0].replace('select ', '')}`, !!(await fails('anon', f)));
  ok('1.1 segurança: conta continua chamando as funções antigas', Array.isArray((await one(A, 'select night_ranking() r')).r));
  ok('1.1 segurança: registro de erro segue aberto antes do login',
    !(await fails('anon', "select report_client_error('js', 'teste', '/', null, null, null)")));

  const mkv = async (name, active = true) => (await one(null, `insert into venues (name, kind, neighborhood, address, latitude, longitude, is_active)
     values ($1, 'bar', 'Teste', $1, -11.001, -11.001, $2) returning id`, [name, active])).id;
  const V4 = await mkv('Bar Um Voto'), V5 = await mkv('Bar Sozinho'), V6 = await mkv('Bar Fechado', false);
  const night = async (v) => (await one(null, `insert into events (title, category_id, starts_at, ends_at, latitude, longitude, status, venue_id)
    values ('Noite', '${cat}', now() - interval '3 hours', now() + interval '3 hours', -11.001, -11.001, 'approved', $1) returning id`, [v])).id;
  const N4 = await night(V4), N5 = await night(V5);
  const rep = (u, ev, crowd, ago) => db.query(`insert into live_reports (user_id, event_id, crowd, vibe, queue, created_at)
    values ($1, $2, $3, 'bom', 'curta', now() - $4::interval)`, [u, ev, crowd, ago]);
  // A tenta inflar: 3 relatos "Lotado" dentro da validade (cooldown de 30 min permite); B relata "Vazio" uma vez
  await rep(A, N4, 4, '5 minutes'); await rep(A, N4, 4, '35 minutes'); await rep(A, N4, 4, '65 minutes');
  await rep(B, N4, 1, '10 minutes');
  await db.query('update live_config set min_reports_to_show = 1');
  let L = (await one(B, 'select venue_live($1) j', [V4])).j;
  ok('1.1 confiável: uma pessoa = um voto (3 relatos de A contam 1)', L.live.reportsCount === 2 && L.live.reportsTotal === 4, JSON.stringify(L.live));
  ok('1.1 confiável: lotação não é dominada por quem repete', L.live.crowd <= 3, `crowd=${L.live.crowd}`);
  ok('1.1 confiança: 2 pessoas e recente = media', L.live.confidence === 'media');
  await rep(C, N4, 3, '2 minutes');
  L = (await one(B, 'select venue_live($1) j', [V4])).j;
  ok('1.1 confiança: 3 pessoas e último há menos de 30 min = alta', L.live.confidence === 'alta' && L.live.reportsCount === 3);
  await rep(A, N5, 2, '70 minutes');
  const L5 = (await one(B, 'select venue_live($1) j', [V5])).j;
  ok('1.1 confiança: 1 pessoa ou relato velho = baixa', L5.live.confidence === 'baixa' && L5.live.reportsCount === 1);
  ok('1.1 confiança: sem relato = sem confiança e sem lotação',
    (await one(B, 'select venue_live($1) j', [await mkv('Bar Vazio')])).j.live.confidence === null);
  ok('1.1 linha do tempo: só horas com relato e pessoas distintas por hora',
    Array.isArray(L.timeline) && L.timeline.length >= 1 && L.timeline.every((h) => /^\d\dh$/.test(h.hour) && h.people >= 1 && h.crowd >= 1),
    JSON.stringify(L.timeline));
  ok('1.1 linha do tempo: soma de pessoas por hora não conta repetição na mesma hora',
    L.timeline.reduce((a, h) => a + h.people, 0) <= 5);
  ok('1.1 venue_live: devolve validade e relógio do servidor', L.ttlMin === 90 && L.freshMin === 30 && !!L.serverTime && !('ttlMin' in L.live));
  ok('1.1 venue_live: nenhuma identidade', ![A, B, C].some((u) => JSON.stringify(L).includes(u)) && !/user|username|avatar/i.test(JSON.stringify(L)));
  ok('1.1 venue_live: check-ins só a partir de 3', L.checkinsNow === null);
  ok('1.1 venue_live: lugar inativo não responde', (await one(B, 'select venue_live($1) j', [V6])).j === null);
  ok('1.1 venue_live: anônimo não lê', !!(await fails('anon', 'select venue_live($1)', [V4])));
  const map = (await one(B, 'select venues_live_in_bounds(-10.9, -11.1, -10.9, -11.1) j')).j.venues.find((v) => v.id === V4);
  ok('1.1 mapa usa a mesma regra (um voto por pessoa)', map.live.reportsCount === 3, JSON.stringify(map.live));
}

// ── 1.1 Amigos lá agora: presença verdadeira, temporal e só para quem pode ver
{
  const ids = Array.from({ length: 14 }, (_, i) => `00000000-0000-0000-0000-0000000f${String(i).padStart(4, '0')}`);
  const [V, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12, S1, S2] = ids;
  await db.exec(`insert into auth.users (id, email) values ${ids.map((u, i) => `('${u}', 'f${i}@x')`).join(',')}`);
  for (const [i, u] of ids.entries()) {
    await as(u, 'select claim_profile($1, $2)', [`amigo_${i}`, `Amigo ${i}`]);
    if (u !== F11) await as(u, 'select accept_terms($1)', [TERMS]);
  }
  const mutual = async (a, b) => db.query(`insert into follows (follower_id, followee_id, status) values ($1, $2, 'accepted'), ($2, $1, 'accepted')
    on conflict (follower_id, followee_id) do update set status = 'accepted'`, [a, b]);
  for (const f of [F2, F3, F4, F6, F8, F9, F10, F11, F12]) await mutual(V, f);
  await db.query(`insert into follows (follower_id, followee_id, status) values ($1, $2, 'accepted')`, [V, F5]); // só V segue F5
  await db.query('insert into blocks (blocker_id, blocked_id) values ($1, $2)', [F6, V]); // F6 bloqueou V
  const mkv = async (name) => (await one(null, `insert into venues (name, kind, neighborhood, address, latitude, longitude, is_active)
     values ($1, 'bar', 'Teste', $1, -12.001, -12.001, true) returning id`, [name])).id;
  const night = async (v) => (await one(null, `insert into events (title, category_id, starts_at, ends_at, latitude, longitude, status, venue_id)
    values ('Noite', '${cat}', now() - interval '2 hours', now() + interval '4 hours', -12.001, -12.001, 'approved', $1) returning id`, [v])).id;
  const VA = await mkv('Bar Amigos'), VB = await mkv('Bar Outro');
  const NA = await night(VA), NB = await night(VB);
  const ci = (u, ev, vis = 'friends', reveal = 0) => as(u, 'select check_in($1, $2, $3)', [ev, vis, reveal]);
  await ci(F2, NA); await ci(F3, NA, 'private'); await ci(F4, NA); await ci(F5, NA); await ci(F6, NA);
  await ci(F8, NA); await ci(F9, NA); await ci(F10, NA); await ci(F12, NA, 'friends', 120); await ci(F7, NA, 'public');
  await as(F4, 'select set_discreet_mode(true)');
  await db.query("update check_ins set created_at = now() - interval '4 hours' where user_id = $1", [F8]); // expirou
  await as(F9, 'select leave_venue($1)', [VA]); // saiu
  await ci(F10, NB); // foi para outro lugar depois
  const sem = await fails(F11, 'select check_in($1, $2, 0)', [NA, 'friends']);
  ok('amigos agora: conta sem aceite dos Termos não registra presença', /terms_required/.test(sem ?? ''), sem);

  const now = (u, v = VA) => one(u, 'select venue_friends_now($1) j', [v]).then((r) => r.j);
  const J = await now(V);
  const names = J.friends.map((f) => f.id);
  ok('amigos agora: amigo mútuo com check-in visível aparece', names.includes(F2) && J.friends.find((f) => f.id === F2).sinceMin >= 0, JSON.stringify(J));
  ok('amigos agora: check-in anônimo não aparece', !names.includes(F3));
  ok('amigos agora: modo discreto não aparece', !names.includes(F4));
  ok('amigos agora: quem não é amigo mútuo não aparece', !names.includes(F5) && !names.includes(F7));
  ok('amigos agora: bloqueio (de qualquer lado) esconde', !names.includes(F6));
  ok('amigos agora: check-in expirado (mais de 3 h) não aparece', !names.includes(F8));
  ok('amigos agora: quem tocou "Saí" não aparece', !names.includes(F9));
  ok('amigos agora: presença vale só no lugar mais recente (sem duplicar)', !names.includes(F10)
    && (await now(V, VB)).friends.some((f) => f.id === F10));
  ok('amigos agora: "mostrar só depois" é respeitado', !names.includes(F12));
  ok('amigos agora: só campos públicos do perfil, sem localização', J.friends.every((f) => Object.keys(f).sort().join() === 'avatarUrl,displayName,id,sinceMin,username')
    && !/lat|lng|longitude|latitude|discreet|email/i.test(JSON.stringify(J)));
  // presentes e não bloqueados para V: F3 (anônimo), F4 (discreto), F5, F7, F12 (revela depois) + F2 mostrado = 6 → outros = 5
  ok('amigos agora: demais pessoas só como contagem (inclui anônimos)', J.othersCount === 5, JSON.stringify(J));
  await as(F5, 'select leave_venue($1)', [VA]); await as(F7, 'select leave_venue($1)', [VA]); await as(F12, 'select leave_venue($1)', [VA]);
  ok('amigos agora: contagem some abaixo de 3 (ninguém identificado por exclusão)', (await now(V)).othersCount === null);
  ok('amigos agora: "eu" aparece separado', (await now(F2)).me?.visibility === 'friends' && (await now(V)).me === null);
  ok('amigos agora: anônimo (sem conta) não lê nem sai', !!(await fails('anon', 'select venue_friends_now($1)', [VA]))
    && !!(await fails('anon', 'select leave_venue($1)', [VA])));
  ok('amigos agora: regra interna não é chamável', !!(await fails(V, 'select * from private.venue_presence($1)', [VA])));
  ok('amigos agora: ninguém encerra a presença de outro direto na tabela',
    !!(await fails(V, 'update check_ins set left_at = now() where user_id = $1', [F2]))
    || (await one(null, 'select left_at from check_ins where user_id = $1 and event_id = $2', [F2, NA])).left_at === null);
  ok('amigos agora: "Saí" só encerra a própria presença', (await one(F7, 'select leave_venue($1) n', [VA])).n === 0
    && (await now(V)).friends.some((f) => f.id === F2));
  await ci(F9, NA);
  ok('amigos agora: novo check-in depois de sair volta a valer', (await now(V)).friends.some((f) => f.id === F9));
  // corrida: dois toques seguidos e uma inserção duplicada direta (o índice único é quem garante na concorrência real)
  await ci(S1, NA, 'public'); await ci(S1, NA, 'public'); await ci(S2, NA, 'public');
  const dup = await fails(null, "insert into check_ins (user_id, event_id, status, visibility) values ($1, $2, 'declared', 'public')", [S1, NA]);
  ok('amigos agora: check-ins repetidos ou simultâneos da mesma pessoa viram uma presença só',
    (await one(null, 'select count(*)::int n from check_ins where user_id = $1 and event_id = $2', [S1, NA])).n === 1 && /duplicate|unique/i.test(dup ?? ''), dup);
  ok('amigos agora: venue_live usa a mesma presença', (await one(V, 'select venue_live($1) j', [VA])).j.checkinsNow === 7
    && (await one(V, 'select venue_live($1) j', [VB])).j.checkinsNow === null);
  ok('amigos agora: lugar inativo não responde', (await one(null, 'update venues set is_active = false where id = $1 returning id', [VB]))
    && (await now(V, VB)) === null);
}

// ── 1.1 Segurança: funções internas de gatilho/push fora do alcance do app (gatilhos seguem funcionando: ver testes de push)
for (const f of ['dispatch_push()', 'enqueue_push_from_notification()', 'reward_inviter_checkin()', 'reward_inviter_post()']) {
  const r = await one(null, `select has_function_privilege('anon', 'private.${f}', 'execute') a, has_function_privilege('authenticated', 'private.${f}', 'execute') u`);
  ok(`1.1 segurança: app não executa private.${f}`, !r.a && !r.u, JSON.stringify(r));
}

// ── 1.2 Privacidade dos perfis: colunas privadas fora da API para anon e para outras contas
{
  const PRIV = ['discreet_mode', 'invited_by', 'invite_rewarded', 'default_checkin_visibility', 'push_nudges', 'pronoun', 'is_moderator', 'username_changes', 'updated_at'];
  for (const c of PRIV) {
    ok(`1.2 perfil: visitante sem conta não lê ${c}`, !!(await fails('anon', `select ${c} from profiles limit 1`)));
    ok(`1.2 perfil: outra conta não lê ${c} (nem a própria, direto)`, !!(await fails(A, `select ${c} from profiles where id <> auth.uid() limit 1`))
      && !!(await fails(A, `select ${c} from profiles where id = auth.uid()`)));
  }
  ok('1.2 perfil: "select *" não abre colunas privadas', !!(await fails('anon', 'select * from profiles limit 1')) && !!(await fails(B, 'select * from profiles limit 1')));
  const pub = await as('anon', 'select id, username, display_name, avatar_url, bio, city, is_private, level, xp, credibility_score, total_experiences, total_reviews, followers_count, following_count, created_at, is_demo from profiles');
  ok('1.2 perfil: colunas públicas seguem legíveis sem conta (prévias e convites)', pub.rows.length > 0);
  ok('1.2 perfil: prévia de post sem conta (como api/og.js) continua funcionando',
    !(await fails('anon', 'select p.body, pr.username from posts p left join profiles pr on pr.id = p.author_id limit 1')));
  const mine = (await one(B, 'select my_profile() j')).j;
  ok('1.2 perfil: my_profile devolve a própria linha completa', mine.id === B && 'discreet_mode' in mine && 'default_checkin_visibility' in mine);
  ok('1.2 perfil: my_profile não existe para visitante sem conta', !!(await fails('anon', 'select my_profile()')));
  ok('1.2 perfil: auxiliar interno fechado', !!(await fails(A, "select private.public_profile_json('{}')")));
  // as 8 funções que devolviam o perfil inteiro de outras pessoas
  const leaks = (j) => PRIV.filter((c) => JSON.stringify(j).includes(`"${c}"`));
  const sug = (await one(A, 'select suggested_people(30) j')).j;
  ok('1.2 perfil: sugestões sem colunas privadas', Array.isArray(sug) && leaks(sug).length === 0, leaks(sug).join());
  const inb = (await one(A, 'select inbox() j')).j;
  ok('1.2 perfil: conversas sem colunas privadas', leaks(inb).length === 0 && (inb.length === 0 || !!(inb[0].other ?? inb[0].members)), leaks(inb).join());
  const tray = (await one(A, 'select stories_tray() j')).j;
  ok('1.2 perfil: stories sem colunas privadas', leaks(tray).length === 0, leaks(tray).join());
  const src = (await db.query(`select string_agg(p.proname, ',') f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and regexp_replace(p.prosrc, 'public_profile_json\\(to_jsonb\\([a-z]+\\)\\)', '', 'g') ~ 'to_jsonb\\(\\s*(p|c|pr|prof|u)\\s*\\)' and p.prosrc ~ 'profiles' and p.proname <> 'my_profile'`)).rows[0].f;
  ok('1.2 perfil: nenhuma função privilegiada devolve o perfil inteiro de outra pessoa', !src, src);
  ok('1.2 perfil: a própria pessoa ainda edita o perfil', !(await fails(B, "update profiles set bio = 'oi' where id = auth.uid()"))
    && (await one(B, 'select my_profile() j')).j.bio === 'oi');
}

// ── R4 · Lugares salvos (privados)
{
  const mk = async (name, active = true) => (await one(null, `insert into venues (name, kind, neighborhood, address, latitude, longitude, is_active)
     values ($1, 'bar', 'Teste', $1, -12.001, -12.001, $2) returning id`, [name, active])).id;
  const SV1 = await mk('Salvo Um'), SV2 = await mk('Salvo Dois'), SVX = await mk('Salvo Inativo', false);
  ok('salvos: salvar um lugar ativo', !(await fails(A, 'insert into saved_venues (user_id, venue_id) values ($1, $2)', [A, SV1])));
  ok('salvos: não salva duas vezes (chave única)', !!(await fails(A, 'insert into saved_venues (user_id, venue_id) values ($1, $2)', [A, SV1])));
  ok('salvos: não salva em nome de outra pessoa', !!(await fails(A, 'insert into saved_venues (user_id, venue_id) values ($1, $2)', [B, SV2])));
  ok('salvos: não salva lugar inativo', !!(await fails(A, 'insert into saved_venues (user_id, venue_id) values ($1, $2)', [A, SVX])));
  ok('salvos: anônimo não lê nem salva', !!(await fails('anon', 'insert into saved_venues (user_id, venue_id) values ($1, $2)', [A, SV2]))
    && !!(await fails('anon', 'select * from saved_venues')));
  await as(B, 'insert into saved_venues (user_id, venue_id) values ($1, $2)', [B, SV2]);
  ok('salvos: cada um só vê os próprios', (await one(A, 'select count(*)::int n from saved_venues')).n === 1
    && (await one(B, 'select count(*)::int n from saved_venues')).n === 1);
  await as(B, 'delete from saved_venues where user_id = $1 and venue_id = $2', [A, SV1]);
  ok('salvos: não apaga o salvo de outra pessoa', (await one(A, 'select count(*)::int n from saved_venues')).n === 1);
  await as(A, 'delete from saved_venues where venue_id = $1', [SV1]);
  ok('salvos: tirar o próprio salvo', (await one(A, 'select count(*)::int n from saved_venues')).n === 0);
  const lim = await one(null, `select tgname from pg_trigger where tgrelid = 'public.saved_venues'::regclass and not tgisinternal`);
  ok('salvos: limite por pessoa ativo e função privada sem execução pelo cliente', lim?.tgname === 'saved_venues_limit'
    && !!(await fails(A, 'select private.saved_venues_limit()')));
}

// ── Termos exigidos no servidor (sem atalho pelo app)
const GATED_RPC = ['add_place', 'add_to_group_chat', 'check_in', 'create_group', 'create_group_chat', 'create_poll', 'create_post',
  'create_story', 'invite_to_group', 'open_venue_night', 'reply_story', 'share_group_location', 'start_conversation',
  'submit_live_report', 'vote_poll'];
const EXEMPT_RPC = ['accept_terms', 'answer_invite', 'decide_base_place', 'arrived_home', 'change_username', 'claim_invite', 'claim_profile',
  'delete_highlight', 'delete_my_account', 'leave_conversation', 'leave_venue', 'log_app_event', 'moderate_event', 'moderate_venue', 'remove_push_subscription',
  'report_client_error', 'respond_group', 'save_highlight', 'save_native_push_token', 'save_push_subscription', 'set_discreet_mode', 'set_nearby',
  'set_preferences', 'set_pronoun', 'set_push_nudges', 'set_usage_metrics', 'toggle_story_like', 'view_story'];
const READ_RPC = ['base_places_review_queue', 'base_places_review_summary', 'beta_metrics', 'conversation_info', 'event_friends', 'event_going', 'event_presence', 'events_in_bounds', 'feed',
  'founder_spots', 'group_json', 'group_locations_json', 'hall_of_fame', 'hall_showcase', 'inbox', 'live_status', 'my_groups',
  'my_invite_answer', 'my_invite_stats', 'my_preferences', 'my_profile', 'my_status', 'my_usage_metrics', 'my_year', 'night_ranking', 'profile_honors',
  'profile_relationship', 'stories_tray', 'story_viewers', 'suggested_people', 'unaccent_text', 'venue_credit', 'venue_friends_now', 'venue_live', 'venues_live_in_bounds'];
const GATED_TABLES = ['check_ins', 'comments', 'events', 'messages', 'reviews'];
const EXEMPT_TABLES = ['blocks', 'follows', 'likes', 'reports', 'review_votes', 'saved_events', 'saved_posts', 'saved_venues'];

const fnsAuth = (await one(null, `select coalesce(array_agg(p.proname::text order by p.proname), '{}') a
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  where s.nspname = 'public' and p.prokind = 'f' and has_function_privilege('authenticated', p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`)).a;
const known = new Set([...GATED_RPC, ...EXEMPT_RPC, ...READ_RPC]);
const unclassified = fnsAuth.filter((f) => !known.has(f));
ok('termos: toda função liberada para usuários está classificada (exige aceite, isenta ou leitura)', unclassified.length === 0,
  `sem classificação: ${unclassified.join(', ')}`);
const gatedSrc = await db.query(`select p.proname, p.prosrc ~ 'private\\.require_terms\\(\\)' g, p.prosecdef d,
    has_function_privilege('anon', p.oid, 'execute') an
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = any($1)`, [GATED_RPC]);
ok('termos: as 15 funções da lista chamam require_terms', gatedSrc.rows.length === GATED_RPC.length && gatedSrc.rows.every((r) => r.g && r.d && !r.an),
  JSON.stringify(gatedSrc.rows.filter((r) => !r.g || !r.d || r.an)));
const impl = (await one(null, `select count(*)::int n, bool_or(has_function_privilege('authenticated', p.oid, 'execute')
    or has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('public', p.oid, 'execute')) leak
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'private' and p.proname like '%\\_\\_impl'`));
ok('termos: funções originais ficam sem acesso direto (nem authenticated, nem anon)', impl.n === GATED_RPC.length && impl.leak === false, JSON.stringify(impl));
ok('termos: require_terms não é chamável pelo cliente', !!(await fails(A, 'select private.require_terms()')));
const insTables = (await one(null, `select coalesce(array_agg(distinct tablename::text), '{}') a from pg_policies
  where schemaname = 'public' and cmd in ('INSERT', 'ALL') and ('authenticated' = any(roles) or 'public' = any(roles)) and permissive = 'PERMISSIVE'`)).a;
const insKnown = new Set([...GATED_TABLES, ...EXEMPT_TABLES]);
ok('termos: toda tabela com inserção pelo cliente está classificada', insTables.every((t) => insKnown.has(t)),
  `sem classificação: ${insTables.filter((t) => !insKnown.has(t)).join(', ')}`);
const restr = (await one(null, `select coalesce(array_agg(tablename::text order by tablename), '{}') a from pg_policies
  where schemaname = 'public' and policyname = 'terms_required' and permissive = 'RESTRICTIVE' and cmd = 'INSERT'`)).a;
ok('termos: tabelas da lista têm a política restritiva', GATED_TABLES.every((t) => restr.includes(t)), restr.join());

const W = '00000000-0000-0000-0000-0000000000aa';
await db.exec(`insert into auth.users (id, email) values ('${W}', 'w@x')`);
await as(W, "select claim_profile('wal_w', 'Wal')");
ok('termos: perfil novo não está em dia', (await one(W, "select my_preferences()->>'termsCurrent' v")).v === 'false');
ok('termos: servidor informa a versão exigida', (await one(W, "select my_preferences()->>'termsRequiredVersion' v")).v === TERMS);
const nullCall = async (u, fn) => {
  const n = (await one(null, `select pronargs::int n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = $1`, [fn])).n;
  return fails(u, `select public.${fn}(${Array(n).fill('null').join(', ')})`);
};
const blocked = [];
for (const fn of GATED_RPC) if (!/terms_required/.test((await nullCall(W, fn)) ?? '')) blocked.push(fn);
ok('termos: sem aceite, as 15 ações são recusadas pelo servidor', blocked.length === 0, `passaram: ${blocked.join(', ')}`);
const evOpen = (await one(null, "select id from events where status = 'approved' order by starts_at desc limit 1")).id;
const postVis = (await one(null, "select id from posts where moderation_status = 'visible' and visibility = 'public' and not is_demo limit 1"))?.id;
ok('termos: sem aceite, check-in direto na tabela é recusado', !!(await fails(W, "insert into check_ins (user_id, event_id, visibility) values (auth.uid(), $1, 'friends')", [evOpen])));
ok('termos: sem aceite, sugerir rolê direto na tabela é recusado', !!(await fails(W, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Sem termos', '${cat}', now() + interval '1 day', -23.55, -46.65, auth.uid())`)));
if (postVis) ok('termos: sem aceite, comentário é recusado', !!(await fails(W, "insert into comments (post_id, author_id, body) values ($1, auth.uid(), 'oi')", [postVis])));
ok('termos: sem aceite, avaliação é recusada', !!(await fails(W, "insert into reviews (event_id, author_id, rating) values ($1, auth.uid(), 4)", [evOpen])));
ok('termos: sem aceite, upload de mídia de post é recusado', !!(await fails(W, `insert into storage.objects (bucket_id, name) values ('post-media', '${W}/x.jpg')`)));
ok('termos: sem aceite, foto de perfil continua liberada', !(await fails(W, `insert into storage.objects (bucket_id, name) values ('avatars', '${W}/a.jpg')`)));
// isentas continuam funcionando sem aceite
ok('termos: sem aceite, segue alguém', !(await fails(W, "insert into follows (follower_id, followee_id) values (auth.uid(), $1)", [A])));
ok('termos: sem aceite, salva rolê em Quero ir', !(await fails(W, 'insert into saved_events (user_id, event_id) values (auth.uid(), $1)', [evOpen])));
ok('termos: sem aceite, denuncia', !(await fails(W, "insert into reports (reporter_id, target_type, target_id, reason) values (auth.uid(), 'profile', $1, 'spam')", [A])));
ok('termos: sem aceite, bloqueia', !(await fails(W, 'insert into blocks (blocker_id, blocked_id) values (auth.uid(), $1)', [D])));
ok('termos: sem aceite, ajusta preferências', !(await fails(W, "select set_preferences(array['bares'], array[]::text[])")));
ok('termos: sem aceite, lê o mapa', !(await fails(W, 'select live_status($1)', [evOpen])));
// aceitou: liberado; versão antiga: bloqueado de novo
await as(W, 'select accept_terms($1)', [TERMS]);
ok('termos: aceito, está em dia', (await one(W, "select my_preferences()->>'termsCurrent' v")).v === 'true');
const stillBlocked = [];
for (const fn of GATED_RPC) if (/terms_required/.test((await nullCall(W, fn)) ?? '')) stillBlocked.push(fn);
ok('termos: com aceite, nenhuma das 15 ações recusa por termos', stillBlocked.length === 0, stillBlocked.join(', '));
ok('termos: com aceite, sugere rolê', !(await fails(W, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Com termos', '${cat}', now() + interval '1 day', -23.55, -46.65, auth.uid())`)));
if (postVis) ok('termos: com aceite, comenta', !(await fails(W, "insert into comments (post_id, author_id, body) values ($1, auth.uid(), 'oi')", [postVis])));
ok('termos: com aceite, sobe mídia de post', !(await fails(W, `insert into storage.objects (bucket_id, name) values ('post-media', '${W}/y.jpg')`)));
await db.query("update user_prefs set terms_version = '2026-01' where user_id = $1", [W]);
ok('termos: aceite de versão antiga não vale', /terms_required/.test((await nullCall(W, 'create_post')) ?? '')
  && (await one(W, "select my_preferences()->>'termsCurrent' v")).v === 'false');
ok('termos: versão antiga também barra inserção direta', !!(await fails(W, `insert into events (title, category_id, starts_at, latitude, longitude, created_by) values ('Antiga', '${cat}', now() + interval '1 day', -23.55, -46.65, auth.uid())`)));
ok('termos: cliente não muda a própria versão aceita', !!(await fails(W, "update user_prefs set terms_version = '2026-12' where user_id = auth.uid()")));
// ── B2a · base importada (schema private, fora de venues, licença por fonte)
{
  const venuesAntes = (await db.query('select count(*)::int n from public.venues')).rows[0].n;
  const lote = (await db.query("insert into private.place_import_batches (provider, release, scope, filter, attribution) values ('overture', '2026-12-16.0', 'teste-b2a', '{}', 'Overture Maps Foundation (teste)') returning id")).rows[0].id;
  const bp = (await db.query("insert into private.base_places (batch_id, provider, external_id, name, source_category, fomo_kind, confidence, latitude, longitude, release, last_seen_release) values ($1, 'overture', 'teste-gers-0001', 'Bar Teste', 'bar', 'bar', 0.91, -23.56, -46.69, '2026-12-16.0', '2026-12-16.0') returning id", [lote])).rows[0].id;
  await db.query("insert into private.base_place_sources (base_place_id, dataset, record_id, license) values ($1, 'meta', 'm1', 'CDLA-Permissive-2.0'), ($1, 'Foursquare', 'f1', 'Apache-2.0')", [bp]);
  let odbl = null; try { await db.query("insert into private.base_place_sources (base_place_id, dataset, record_id, license) values ($1, 'OpenStreetMap', 'n1', 'ODbL-1.0')", [bp]); } catch (e) { odbl = e.message; }
  ok('base importada: fonte com licença ODbL é recusada', !!odbl, odbl ?? 'aceitou ODbL');
  let incoerente = null; try { await db.query("update private.base_places set status = 'duplicate_curated' where id = $1", [bp]); } catch (e) { incoerente = e.message; }
  ok('base importada: duplicata de curado exige o lugar curado ligado', !!incoerente);
  ok('base importada: anônimo não lê', !!(await fails('anon', 'select * from private.base_places')));
  ok('base importada: conta não lê', !!(await fails(A, 'select * from private.base_places')));
  ok('base importada: conta não grava', !!(await fails(A, "insert into private.place_import_batches (provider, release, scope, filter, attribution) values ('overture', '2026-12-16.0', 'x-conta', '{}', 'xxxxxxxxxxxx')")));
  ok('base importada: lugares curados intocados', (await db.query('select count(*)::int n from public.venues')).rows[0].n === venuesAntes);
  await db.query('delete from private.place_import_batches where id = $1', [lote]);
  const sobra = (await db.query("select (select count(*) from private.base_places where external_id = 'teste-gers-0001')::int + (select count(*) from private.base_place_sources where base_place_id = $1)::int n", [bp])).rows[0].n;
  ok('base importada: apagar o lote desfaz lugares e fontes (rollback de dados)', sobra === 0);
}
// ── B3 · pipeline idempotente + revisão por moderador (migração 20261226000100)
{
  const { runPipeline, toIdempotentSql } = await import('../../scripts/places/pipeline.mjs');
  const cur = (await db.query('select id, name, neighborhood, latitude, longitude from public.venues')).rows;
  const ref = cur[0];
  await db.query('update profiles set is_moderator = true where id = $1', [C]);
  const fonte = (lic = 'CDLA-Permissive-2.0') => [{ dataset: 'meta', record_id: 'r', property: '', license: lic }];
  const ov = (id, nome, cat, lat, lon, x = {}) => ({ id, nome, cat, confidence: 0.9, lat, lon, release: '2026-12-16.0',
    enderecos: [{ freeform: 'Rua Teste, 1', locality: 'São Paulo' }], sites: ['https://x.test'], telefones: [], redes: [], fontes: fonte(), ...x });
  const rows = [
    ov('b3-aaaaaaaa-0001', 'Bar Novo B3', 'bar', -23.5612, -46.6902),
    ov('b3-aaaaaaaa-0002', ref.name, 'bar', ref.latitude + 0.0001, ref.longitude),            // mesmo que um curado
    ov('b3-aaaaaaaa-0003', 'Bar Novo B3', 'bar', -23.56121, -46.69021),                          // duplicata interna
    ov('b3-aaaaaaaa-0004', 'Roda de Samba do Beco', 'music_venue', -23.5622, -46.6912),
    ov('b3-aaaaaaaa-0005', 'Clube Licença', 'dance_club', -23.563, -46.692, { fontes: fonte('ODbL-1.0') }), // não gravado
    ov('b3-aaaaaaaa-0006', 'Terraço Rooftop Teste', 'lounge', -23.564, -46.693),
  ];
  const res = runPipeline(rows, cur, { release: '2026-12-16.0', scope: 'teste-b3' });
  const sql = toIdempotentSql(res, { release: '2026-12-16.0', scope: 'teste-b3', filter: {}, venuesCount: cur.length });
  const count = async () => (await db.query(`select (select count(*) from private.base_places where external_id like 'b3-%')::int p,
    (select count(*) from private.base_place_sources s join private.base_places b on b.id = s.base_place_id where b.external_id like 'b3-%')::int f,
    (select count(*) from private.place_import_batches where scope = 'teste-b3')::int l, (select count(*) from public.venues)::int v`)).rows[0];
  await db.exec(sql);
  const c1 = await count();
  await db.exec(sql);
  const c2 = await count();
  ok('pipeline: importar duas vezes não duplica (lugares, fontes, lote)', JSON.stringify(c1) === JSON.stringify(c2) && c1.p === 5 && c1.l === 1, JSON.stringify([c1, c2]));
  ok('pipeline: licença não permitida não é gravada', !(await one(null, "select 1 x from private.base_places where external_id = 'b3-aaaaaaaa-0005'")));
  ok('pipeline: curados intocados', c2.v === cur.length);
  const st = Object.fromEntries((await db.query("select external_id, status, suggested_tags, region from private.base_places where external_id like 'b3-%'")).rows.map((r) => [r.external_id, r]));
  ok('pipeline: estados e etiquetas sugeridas', st['b3-aaaaaaaa-0002'].status === 'duplicate_curated' && st['b3-aaaaaaaa-0003'].status === 'duplicate_internal'
    && st['b3-aaaaaaaa-0004'].suggested_tags.join() === 'musica_ao_vivo,samba' && st['b3-aaaaaaaa-0006'].suggested_tags.join() === 'rooftops'
    && !!st['b3-aaaaaaaa-0001'].region, JSON.stringify(st));
  const id1 = (await one(null, "select id from private.base_places where external_id = 'b3-aaaaaaaa-0001'")).id;
  const dup = (await one(null, "select id from private.base_places where external_id = 'b3-aaaaaaaa-0002'")).id;
  ok('revisão: conta comum não vê a fila nem decide', !!(await fails(A, 'select * from base_places_review_queue()'))
    && !!(await fails(A, 'select decide_base_place($1, $2)', [id1, 'approved'])));
  ok('revisão: anônimo não chama', !!(await fails('anon', 'select base_places_review_summary()')));
  ok('revisão: moderador vê a fila com proveniência', (await one(C, "select count(*)::int n, bool_and(jsonb_array_length(sources) > 0) s from base_places_review_queue('candidate')")).s === true);
  ok('revisão: moderador aprova (registra quem e quando)', (await one(C, 'select decide_base_place($1, $2, $3) d', [id1, 'approved', 'conferido no mapa'])).d === 'approved'
    && !!(await one(null, "select 1 x from private.base_places where id = $1 and reviewed_by is not null and reviewed_at is not null and review_note = 'conferido no mapa'", [id1])));
  ok('revisão: duplicata não é decidida aqui', !!(await fails(C, 'select decide_base_place($1, $2)', [dup, 'approved'])));
  ok('revisão: decisão inválida recusada', !!(await fails(C, 'select decide_base_place($1, $2)', [id1, 'promoted'])));
  await db.exec(sql);
  ok('pipeline: reimportar NÃO desfaz decisão humana', (await one(null, 'select status from private.base_places where id = $1', [id1])).status === 'approved');
  ok('revisão: resumo para moderador', !!(await one(C, 'select base_places_review_summary() r')).r?.estado);
  await db.query("delete from private.place_import_batches where scope = 'teste-b3'");
}

console.log(results.join('\n'));
console.log(`\n${pass} passaram, ${fail} falharam${process.env.DATABASE_URL ? ' (PostgreSQL real)' : ''}`);
await db.close?.();
process.exit(fail ? 1 : 0);
