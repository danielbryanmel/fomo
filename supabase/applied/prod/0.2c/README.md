# 0.2c em produção — 19/12/2026 (autorizada pelo dono às 01:37)

Projeto `eecdustglctcjirfbsrr` ("fomo"), PostgreSQL 17.12, ACTIVE_HEALTHY. Cada passo: retrato compacto antes →
`apply_migration` com o arquivo original → retrato depois → `--verify-compact` (código 0 = resto do schema idêntico e
cada objeto do passo exatamente como o esperado).

| Passo | Arquivo | Versão em produção | md5 aplicado = arquivo | Objetos | Verify |
|---|---|---|---|---|---|
| 1 | 20261207000100_terms_and_account_deletion | 20261219043826 | 8b3996d8… | 748 → 750 | 8/8, resto igual |
| 2 | 20261207000200_sync_with_production | 20261219044032 | 4c1c9152… | 750 → 750 | no-op 8/8 (`--allow-noop`) |
| 3 | 20261217000100_venue_night_privacy | 20261219044149 | a0531827… | 750 → 748 | 4/4, resto igual; 1 vínculo → privado |
| 4 | merge PR #1 `046dba7` → `main` `1c7b187` | Vercel success (deploy E2kdQWKp…) | — | — | pacote conferido |
| 5 | 20261216000100_terms_gate | 20261219044925 | 6b3774ad… | 748 → 772 | 41/41, resto igual |

Pacote publicado (fomo-ten-tau.vercel.app, buscado de fora): URL Supabase só `eecdustglctcjirfbsrr`, chave publicável
de produção, 0 ocorrências do fomo-dev, 0 segredos `sb_secret_`, 0 JWT, 0 `service_role`; única menção a VAPID é a
chave PÚBLICA de push; commit `1c7b187` embutido; selo DEV oculto (`isProductionBackend`).
Compatibilidade: as 70 RPCs chamadas pelo app existem em produção; as 5 sem permissão para `authenticated` são das
funções de servidor (login e push).

Teste funcional em produção numa transação desfeita (conta sintética, ROLLBACK; nada gravado — conferido depois):
sem aceite `terms_required`; versão errada `invalid_version`; com aceite: abrir noite ok, check-in ok, relato
`accepted=true`, noite sem autor público, linha de `events` sem o id da pessoa, tabela privada recusada para a conta,
vínculo guardado no privado, `events_in_bounds` e `feed` respondendo.
Catálogo: anon não executa nenhuma das 18 ações protegidas; nenhuma `__impl` executável pelo app; 6 políticas e 15
porteiros ativos; `events.opened_by` não existe.

Não feito: chamada HTTP de fora com a chave pública (bloqueada pelo modo automático desta sessão); a tela publicada não
foi aberta num navegador (ambiente sem acesso à Vercel); nenhum acesso real ocorreu desde o deploy (madrugada).

Uso real depois da publicação (logs da API de produção, 04:38–05:00 UTC): 42 requisições de navegador, todas 200,
incluindo `my_preferences` (chamada do app novo) às 04:57–04:58 UTC — depois do deploy (04:45) e da `terms_gate`
(04:49). Nenhum 5xx na API nem no banco.
