-- Pronto para o beta: aceite dos termos (com 18+) e exclusão da própria conta.

alter table public.profiles add column if not exists terms_accepted_at timestamptz;
alter table public.profiles add column if not exists terms_version text check (char_length(terms_version) <= 20);
grant select (terms_accepted_at, terms_version) on public.profiles to authenticated;

-- a pessoa confirma que tem 18 anos ou mais e aceita os Termos e a Política de Privacidade
create or replace function public.accept_terms(p_version text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_version is null or char_length(p_version) > 20 then raise exception 'invalid_version' using errcode = '22023'; end if;
  update profiles set terms_accepted_at = now(), terms_version = p_version where id = auth.uid();
end $$;
revoke execute on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;

-- exclui a própria conta: o login some e tudo que é seu vai junto (perfil, posts, stories, check-ins,
-- mensagens, grupos que você criou). Os arquivos de foto o app apaga antes de chamar esta função.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  delete from auth.users where id = uid;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
