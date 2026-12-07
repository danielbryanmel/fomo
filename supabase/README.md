# Banco do FOMO (Supabase)

```
migrations/                        36 migrações, aplicadas em ordem de versão (prefixo numérico ÚNICO)
seed.sql                           categorias, níveis, regras de XP, config ao vivo, conquistas
jobs.sql                           agendamentos (pg_cron) — rodar depois de habilitar a extensão
tests/run.mjs                      352 testes de segurança/regras (Postgres em memória, PGlite)
../scripts/schema-diff.mjs         comparador migrações × produção (somente leitura)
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
5. **Antes de aplicar em produção**, rode o comparador e confira que só aparece o que a migração nova vai mudar:

```bash
cd supabase/tests && npm ci && cd ../..
node scripts/schema-diff.mjs > /tmp/schema-diff.sql   # cole no SQL Editor de produção (só lê)
# resultado esperado depois de aplicar tudo: {"changed_or_only_in_prod": null, "missing_in_prod": null}
```

`node scripts/schema-diff.mjs --compact` gera um SQL menor (por códigos) e `--decode <códigos>` traduz o resultado.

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
