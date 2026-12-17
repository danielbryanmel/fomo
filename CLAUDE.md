# FOMO — contexto para o Claude (leia antes de qualquer tarefa)

Leia também `AGENTS.md` (regras de Expo).

## Quem e como
- Dono: Richard Daniel (@dank). Claude atua como engenheiro sênior, designer e "CEO" do produto.
- Responder em português, direto, e **sempre terminar com ideias novas**.
- Ser proativo e analítico: testar fluxos reais (conteúdo expirado, 2ª conta, app aberto por horas, toque longo) e olhar dados reais de produção, não só o caminho feliz do mock.

## Stack
- Expo SDK 58 + Expo Router + TypeScript, PWA na Vercel: https://fomo-ten-tau.vercel.app
- GitHub `danielbryanmel/fomo`, push na `main` = deploy. Conferir: `curl -s https://api.github.com/repos/danielbryanmel/fomo/commits/main/status`
- Supabase projeto `eecdustglctcjirfbsrr` = PRODUÇÃO (RLS em tudo, regras em RPCs SECURITY DEFINER, helpers no schema `private`).
- Supabase `wxgedfotamcfqvewbfxh` (`fomo-dev`) = desenvolvimento e Preview. Sem dados reais; schema = repositório (774 objetos, 16/12/2026), 69 lugares iguais aos de produção, 3 contas de teste (sem aceite, aceite antigo, em dia). Preview/development SEMPRE usam o fomo-dev pelo código (`scripts/supabase-target.mjs`, build `scripts/build-web.mjs`), e `check-env.mjs` barra Preview com o banco de produção. Roadmap e estado: `docs/roadmap-fomo-2.md`.
- Termos: ações que publicam ou registram presença exigem o aceite NO SERVIDOR (migração `terms_gate`, `private.require_terms`). Lista única: `CONSENT_GATED` em `src/repositories/index.ts` + `GATED_RPC`/`GATED_TABLES` em `supabase/tests/run.mjs`. Função ou tabela nova de escrita sem classificação quebra o CI.
- Edge Functions: `push-dispatch`, `login-username`. `api/og.js` = prévias de convite.
- Repositórios no cliente: `src/repositories/{supabase,mock}` com a mesma interface (`types.ts`).

## Comandos
- Tipos: `npx tsc --noEmit` (rotas tipadas: `CI=1 timeout 60 npx expo start --port 8099` para regenerar)
- Testes do banco (PGlite): `cd supabase/tests && npm ci && node run.mjs` (398 passando em 17/12/2026; também em PostgreSQL 17.12)
- CI: `.github/workflows/ci.yml` roda `tsc` + testes do banco a cada push (não faz deploy).
- Schema × produção (só leitura): `node scripts/schema-diff.mjs` gera um SELECT para rodar em produção que devolve só as diferenças.
- Antes/depois de cada migração: `--expect`, `--snapshot-sql`, `--verify antes.json depois.json <arquivo>` (falha se mudar algo fora do escopo). Histórico: `supabase/migration-history.json` (arquivo → versão em produção, null = pendente), conferido por `--check-manifest` (CI) e `--check-history`. Testes: `node --test scripts/schema-diff.test.mjs`.
- Build mock: `EXPO_PUBLIC_SUPABASE_URL= EXPO_PUBLIC_SUPABASE_ANON_KEY= EXPO_OFFLINE=1 npx expo export -p web --output-dir /tmp/dist-mock`
- Migrações: arquivo novo em `supabase/migrations/` com versão ÚNICA, testar no PGlite, conferir com `scripts/schema-diff.mjs`, aplicar com o MCP do Supabase (`apply_migration`) só com aprovação do dono, verificar com `--verify` e registrar a versão em `supabase/migration-history.json`. Nunca `supabase db push`. Nunca editar migração já aplicada. Produção é PostgreSQL 17 (PGlite é 18).
- Commits terminam com as linhas de atribuição do Claude.

## Regras que não mudam
- Nunca service_role, chave VAPID privada ou segredo de cron no cliente ou em resposta.
- Não confiar em XP, nota, check-in ou pontuação vindos do cliente.
- Custo zero (planos grátis). Privacidade: check-in padrão "amigos".
- Não declarar pronto sem teste real. Não digitar senhas nem revelar senha/e-mail de usuários.
- Ações destrutivas no banco só com pedido explícito do dono.

## Estado em 06/12/2026
- 8 usuários reais, 6 moderadores, 69 lugares curados, 1 check-in real no total, 0 relatos de lotação.
- Conteúdo demo desligado em produção (`private.set_demo(false)`, reversível).
- Últimas entregas: "Tô aqui" (check-in em qualquer lugar + criar lugar com OpenStreetMap), cartão "Tá no X?" perto de lugar à noite, pergunta após story, Primeiros passos, selo Desbravador, fotos da galera/crédito na página do lugar, resumo semanal da moderação.
- Pendente: sugestão "Casa do richa" na fila de moderação (decisão humana).
- Fila de ideias: Top 5 da semana; lugar "Confirmado pela galera" após 3 check-ins; "Quem tá aqui agora" na página do lugar; push de relato 40 min após check-in.
- Retrato completo do app: `docs/estado-atual.md`.
