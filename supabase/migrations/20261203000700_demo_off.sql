-- Beta com gente real: o conteúdo de demonstração sai de cena, SEM apagar nada (dá para religar).
-- private.set_demo(false): para os robôs, cancela os rolês demo, esconde posts/stories demo e
-- tira os convites de grupos demo da lista das pessoas reais. private.set_demo(true) desfaz.
create or replace function private.set_demo(p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_on then
    update posts set moderation_status = 'visible' where is_demo and moderation_status = 'hidden';
    update group_members gm set status = 'invited', responded_at = null
      from groups g join profiles o on o.id = g.owner_id
      where gm.group_id = g.id and o.is_demo and gm.status = 'declined' and gm.responded_at is null
        and not exists (select 1 from profiles m where m.id = gm.user_id and m.is_demo);
    perform public.demo_refresh();
    if exists (select 1 from pg_extension where extname = 'pg_cron') and not exists (select 1 from cron.job where jobname = 'fomo_demo_refresh') then
      perform cron.schedule('fomo_demo_refresh', '*/15 * * * *', 'select public.demo_refresh();');
    end if;
  else
    if exists (select 1 from pg_extension where extname = 'pg_cron') then
      perform cron.unschedule(jobname) from cron.job where jobname = 'fomo_demo_refresh';
    end if;
    update events set status = 'cancelled' where is_demo and status <> 'cancelled';
    update posts set moderation_status = 'hidden' where is_demo and moderation_status = 'visible';
    update stories set expires_at = least(expires_at, now()) where author_id in (select id from profiles where is_demo);
    -- convites de grupos demo deixam de aparecer para quem é real (responded_at nulo marca que foi o sistema)
    update group_members gm set status = 'declined'
      from groups g join profiles o on o.id = g.owner_id
      where gm.group_id = g.id and o.is_demo and gm.status <> 'declined'
        and not exists (select 1 from profiles m where m.id = gm.user_id and m.is_demo);
  end if;
end $$;
revoke execute on function private.set_demo(boolean) from public, anon, authenticated;

select private.set_demo(false);
