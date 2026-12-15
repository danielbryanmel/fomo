# Banco do FOMO (Supabase)

```
migrations/                        36 migrações, aplicadas em ordem de versão (prefixo numérico ÚNICO)
seed.sql                           categorias, níveis, regras de XP, config ao vivo, conquistas
jobs.sql                           agendamentos (pg_cron) — rodar depois de habilitar a extensão
tests/run.mjs                      382 testes de segurança/regras (Postgres em memória, PGlite)
../scripts/schema-diff.mjs         comparador migrações × produção e antes/depois (somente leitura)
migration-history.json             arquivo → versão aplicada em produção (null = pendente)
```

## Testar localmente (sem conta)

```bash
cd supabase/tests && npm ci && npm test
```

O CI (`.github/workflows/ci.yml`) roda os mesmos testes e o `tsc` a cada push.

## Regras para migrações

1. **Versão única.** O prefixo do arquivo é a versão; dois arquivos com o mesmo prefixo fazem um deles não ser aplicado
   (foi o que aconteceu com `beta` e `growth`: a `beta` nunca chegou a produção e foi substituída em 07/12/2026).
   O comparador e o CI recusam versões repetidas.
2. **Não editar migração já aplicada.** Para mudar algo, crie uma migração nova.
3. **Compatível com PostgreSQL 17** (produção). Os testes rodam em PGlite com PostgreSQL 18: evite recursos novos do 18.
4. **Dado privado não vai para `profiles`.** A tabela tem SELECT na tabela inteira para `anon` e `authenticated` e a
   política deixa ler qualquer perfil: toda coluna nova fica pública. Dado só da pessoa vai para `user_prefs`
   (sem acesso direto) e é lido por RPC, como `my_preferences()`.
4b. **Ação nova que publica algo ou registra presença exige os Termos no servidor.** RPC: chame
   `private.require_terms()` (ou crie como porteiro, igual à migração `terms_gate`). Inserção direta: a tabela
   precisa da política RESTRICTIVE `terms_required`. Classifique a função/tabela em `supabase/tests/run.mjs`
   (o teste "toda função liberada para usuários está classificada" falha se esquecer) e o método em
   `CONSENT_GATED` (`src/repositories/index.ts`). Denunciar, bloquear, excluir conta e "cheguei bem" nunca exigem.
5. **Antes de aplicar em produção**, rode o comparador e confira que só aparece o que a migração nova vai mudar:

```bash
cd supabase/tests && npm ci && cd ../..
node scripts/schema-diff.mjs > /tmp/schema-diff.sql   # cole no SQL Editor de produção (só lê)
# resultado esperado depois de aplicar tudo: {"changed_or_only_in_prod": null, "missing_in_prod": null}
```

`node scripts/schema-diff.mjs --compact` gera um SQL menor (por códigos) e `--decode <códigos>` traduz o resultado.

6. **Aplicar uma migração com prova de escopo** (sempre uma por vez, com aprovação do dono):

```bash
node scripts/schema-diff.mjs --expect supabase/migrations/<arquivo>.sql   # o que ela deve mudar (simulado)
node scripts/schema-diff.mjs --snapshot-sql > /tmp/snap.sql               # rode em produção e salve como antes.json
# aplique SÓ esse arquivo (apply_migration), rode /tmp/snap.sql de novo e salve como depois.json
node scripts/schema-diff.mjs --verify antes.json depois.json supabase/migrations/<arquivo>.sql
```

   O `--verify` sai com código 4 se mudou qualquer objeto fora do esperado, se um objeto esperado ficou diferente do
   que a migração produz ou se nada mudou. Nada é silenciado: tudo o que mudou aparece no relatório.

7. **Registrar no histórico.** Produção grava a data e hora da aplicação como versão; o arquivo mantém a versão do
   repositório. Depois de aplicar, preencha `prod` (e `sha`, o md5 do SQL aplicado) em `supabase/migration-history.json`.
   Arquivo com `"prod": null` é pendente. O CI (`--check-manifest`) recusa arquivo sem registro e migração aplicada editada;
   `--history-sql` + `--check-history historico.json` confere o mapa contra produção.
   **Não use `supabase db push`**: com versões diferentes ele trataria tudo como pendente.

## Colocar no ar

**Opção A — automática:** conecte o conector Supabase no Claude e peça para aplicar. Ele cria o projeto, roda migrations + seed e preenche o `.env.local`.

**Opção B — manual (≈10 min):**
1. Crie um projeto em supabase.com (região São Paulo).
2. SQL Editor → cole e rode, na ordem, os arquivos de `migrations/` e depois `seed.sql`.
3. Database → Extensions → habilite `pg_cron` → rode `jobs.sql`.
4. Authentication → Providers → Email: ligado. Em *Email Templates → Magic Link*, inclua o código: `Seu código FOMO: {{ .Token }}` (o app entra com código de 6 dígitos, sem senha).
5. Project Settings → API Keys → copie a **URL** e a **Publishable key** para `.env.local`:
   ```
   EXPO_PUBLIC_SUPABASE_URL=...
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
   ```
6. Reinicie o app (`INICIAR.bat`). Sem essas variáveis, o app segue em modo demonstração.

**Nunca** coloque a *secret key* (service_role) no app.

## Moderação
Para tornar alguém moderador (aprovar eventos, tratar denúncias): `update profiles set is_moderator = true where username = '...';` no SQL Editor.
