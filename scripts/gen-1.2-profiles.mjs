// Gera a migração 1.2 (privacidade dos perfis) e o rollback a partir das definições ATUAIS (repositório até a 1.0),
// trocando to_jsonb(<perfil>) por private.public_profile_json(...) nas 8 funções que devolviam o perfil inteiro.
import { writeFileSync } from 'node:fs';
import { buildDb } from './schema-diff.mjs';
const FNS = ['conversation_info', 'event_friends', 'group_json', 'group_locations_json', 'inbox', 'stories_tray', 'story_viewers', 'suggested_people'];
export const PUBLIC_COLS = ['id', 'username', 'display_name', 'avatar_url', 'bio', 'city', 'is_private', 'level', 'xp', 'credibility_score',
  'total_experiences', 'total_reviews', 'followers_count', 'following_count', 'created_at', 'is_demo'];
const db = await buildDb();
const defs = [];
for (const f of FNS) {
  const r = (await db.query(`select p.oid::regprocedure::text sig, pg_get_functiondef(p.oid) def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = $1`, [f])).rows;
  if (r.length !== 1) throw new Error(`${f}: ${r.length} definições`);
  defs.push(r[0]);
}
await db.close();
const swap = (def) => def.replace(/to_jsonb\((p|c)\)/g, 'private.public_profile_json(to_jsonb($1))');
const cols = PUBLIC_COLS.map((c) => `'${c}'`).join(', ');
const head = `-- 1.2 · Privacidade dos perfis no banco e na API (não só na tela).
-- Antes: anon e authenticated liam TODAS as colunas de profiles (modo discreto, quem convidou, visibilidade padrão
-- do check-in, notificações, pronome, moderador, trocas de @), e 8 funções devolviam o perfil inteiro de outras pessoas.
-- Depois:
--  * leitura direta da tabela só nas colunas públicas (permissão por coluna para anon e authenticated);
--  * a própria pessoa lê as suas colunas privadas por my_profile() (SECURITY DEFINER, só a própria linha);
--  * as 8 funções devolvem só as colunas públicas (private.public_profile_json).
-- Gerada por scripts/gen-1.2-profiles.mjs. Não altera dados.

create or replace function private.public_profile_json(j jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(j) as e(k, v)
  where k = any (array[${cols}]::text[]);
$$;
revoke execute on function private.public_profile_json(jsonb) from public, anon, authenticated;

revoke select on public.profiles from anon, authenticated;
revoke select (push_nudges, pronoun) on public.profiles from authenticated;
grant select (${PUBLIC_COLS.join(', ')}) on public.profiles to anon, authenticated;

-- A própria linha, completa (configurações, modo discreto, notificações). Nunca devolve a linha de outra pessoa.
create or replace function public.my_profile()
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(p) from public.profiles p where p.id = auth.uid();
$$;
revoke execute on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;
`;
const body = defs.map((d) => swap(d.def).trimEnd() + ';\n').join('\n');
writeFileSync(new URL('../supabase/migrations/20261221000100_profile_privacy.sql', import.meta.url), head + '\n' + body);
const rb = `-- Rollback de 20261221000100_profile_privacy.sql: volta as 8 funções, a leitura da tabela inteira e remove os auxiliares.
revoke select (${PUBLIC_COLS.join(', ')}) on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant select (push_nudges, pronoun) on public.profiles to authenticated;
${defs.map((d) => d.def.trimEnd() + ';').join('\n\n')}
drop function if exists public.my_profile();
drop function if exists private.public_profile_json(jsonb);
`;
writeFileSync(new URL('../supabase/rollback/20261221000100_profile_privacy.rollback.sql', import.meta.url), rb);
console.log(defs.map((d) => `${d.sig}: ${(swap(d.def).match(/public_profile_json/g) ?? []).length} troca(s)`).join('\n'));
