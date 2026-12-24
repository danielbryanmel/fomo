-- 1.1 · Segurança: funções internas de gatilho e de envio de push deixam de ser executáveis por anon e authenticated.
-- O schema private não é exposto pela API, mas a permissão herdada (PUBLIC) não tem motivo para existir.
-- Gatilhos continuam disparando: a permissão de EXECUTE da função de gatilho só é conferida ao criar o gatilho.
-- dispatch_push é chamada pelo agendador (postgres) e por enqueue_push_from_notification (dono): não muda.
revoke execute on function private.dispatch_push() from public, anon, authenticated;
revoke execute on function private.enqueue_push_from_notification() from public, anon, authenticated;
revoke execute on function private.reward_inviter_checkin() from public, anon, authenticated;
revoke execute on function private.reward_inviter_post() from public, anon, authenticated;
