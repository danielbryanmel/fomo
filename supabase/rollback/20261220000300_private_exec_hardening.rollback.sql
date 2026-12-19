-- Rollback de 20261220000300_private_exec_hardening.sql: devolve o EXECUTE padrão (PUBLIC) às 4 funções internas.
grant execute on function private.dispatch_push() to public;
grant execute on function private.enqueue_push_from_notification() to public;
grant execute on function private.reward_inviter_checkin() to public;
grant execute on function private.reward_inviter_post() to public;
