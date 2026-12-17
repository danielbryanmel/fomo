-- Desfaz 20261207000100_terms_and_account_deletion (NÃO desfaz a 20261207000050: as colunas do aceite ficam).
-- Efeito nos dados: aceites gravados continuam nas colunas, mas sem accept_terms ninguém grava novos;
-- contas já excluídas não voltam. events.created_by volta a NOT NULL só se nenhum rolê ficou sem autor.
-- Testado no PGlite: estado depois do rollback = estado antes da migração (scripts/rollback.test.mjs).
begin;
drop function if exists public.delete_my_account();
drop function if exists public.accept_terms(text);

-- my_preferences volta exatamente à definição de 20261203000200_prefs_nearby_metrics.sql
create or replace function public.my_preferences()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('categories', pref_categories, 'styles', pref_styles, 'setAt', prefs_set_at,
    'nearby', push_nearby, 'nearbyAt', near_at)
  from user_prefs where user_id = (select auth.uid())), jsonb_build_object('categories', '{}'::text[], 'styles', '{}'::text[], 'setAt', null, 'nearby', false, 'nearbyAt', null));
$$;
revoke execute on function public.my_preferences() from public, anon;
grant execute on function public.my_preferences() to authenticated;


alter table public.events drop constraint if exists events_moderated_by_fkey;
alter table public.events add constraint events_moderated_by_fkey foreign key (moderated_by) references public.profiles (id);
alter table public.reports drop constraint if exists reports_handled_by_fkey;
alter table public.reports add constraint reports_handled_by_fkey foreign key (handled_by) references public.profiles (id);
alter table public.user_xp_transactions drop constraint if exists user_xp_transactions_reviewed_by_fkey;
alter table public.user_xp_transactions add constraint user_xp_transactions_reviewed_by_fkey foreign key (reviewed_by) references public.profiles (id);

alter table public.events drop constraint if exists events_created_by_fkey;
alter table public.events add constraint events_created_by_fkey foreign key (created_by) references public.profiles (id) on delete cascade;
do $$ begin
  if not exists (select 1 from public.events where created_by is null) then
    alter table public.events alter column created_by set not null;
  else
    raise notice 'events.created_by continua aceitando nulo: há rolês de contas excluídas';
  end if;
end $$;
commit;
