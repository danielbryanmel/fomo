# FOMO 2.0 — Documento mestre de lançamento (25/12/2026, atualizado na R8)

Auditoria P0/P1/P2 com evidência: `AUDITORIA-LANCAMENTO.md`. Roteiros de build, push em aparelho, beta e primeira noite: `PREPARACAO-NATIVO-BETA.md`.

Níveis de validação usados aqui (do mais fraco ao mais forte):
**C** código · **A** teste automatizado · **L** testado localmente (laboratório) · **P** testado em Preview ·
**D** testado em aparelho real · **U** validado com usuários.
Até hoje nada passou de **L**: o Preview não abre a partir das sessões do Claude, e não houve aparelho nem beta.

## 1. Inventário de funcionalidades

| Funcionalidade | Nível | Observação |
| --- | --- | --- |
| Cadastro, login, sessão | C A | não testados de ponta a ponta (exigem conta real; o Claude não digita senhas) |
| Recuperação de senha (código por e-mail) | C | **depende de SMTP próprio**: o envio padrão do Supabase não serve para usuários de fora do time |
| Termos no servidor | C A L | aceite exigido antes de publicar/registrar presença |
| Excluir conta | C A L | tela (#36) + página pública sem login (R8, exigência da Play; testada num build do fomo-dev); função de servidor em produção com 6 testes; fotos em melhor esforço |
| Mapa vivo, pins, filtros, cache por área | C A L | 192 telas sem problema; desempenho medido só com CPU simulada |
| Base de lugares (8.771) | C A L | só no Preview (#30); 0 no fomo-dev (falta segredo); revisão humana não feita |
| Busca (curados + base) | C A L | #32 |
| Ficha do lugar, salvar, compartilhar | C A L | salvar depende da migração `saved_venues` |
| Tô aqui → relato | C A L | 13 casos de erro cobertos no lab |
| Feed Agora, perfil, Meu mapa | C A L | sem conteúdo real (1 check-in real em produção) |
| Convites | C A L | @ conferido (#37) |
| Mensagens, grupos, notificações | C A L | limite de mensagens preparado (#37, migração) |
| Moderação (lugares, base, conteúdo) | C A L | fila da base só no fomo-dev |
| Analytics | C A | eventos de compartilhar dependem da migração RC |
| PWA (instalar, push web) | C L U | push web **funcionando em produção**: 9 pushes na semana, 9 entregues (25/12); no iPhone só com o PWA instalado |
| App nativo | C A | pacotes Android/iOS compilam no CI; nenhum build da EAS |
| Push no app instalado (R8, #38) | C A | 20 testes no banco + 10 de envio/cliente + `deno check`; migração **não aplicada**; fomo-dev sem a função de envio |
| Tema claro/escuro no app (R8, #38) | C A | segue o sistema; `tokens.ts` testado de verdade no Node com Platform/Appearance simulados; sem aparelho |
| Laboratório · conta nova (R8, #38) | A L | 66 telas na varredura do CI (integração); achou 2 defeitos, corrigidos |
| Textos legais em fonte única (R8, #38) | C A | `texts.ts` = texto aceito; testes contra divergência |

## 2. Pendências técnicas
1. ~~Push nativo~~ — feito na R8 (#38), falta aparelho (ver `PREPARACAO-NATIVO-BETA.md` §3).
2. Camada de base e busca na base no mapa nativo (`react-native-maps`) — só web.
3. ~~Tema no nativo~~ — feito na R8 (#38): segue o sistema; trocar recarrega o app.
4. ~~Textos legais em dois lugares~~ — feito na R8 (#38).
5. Aposentar o gerador de base do piloto (B2c) depois do #28.
6. ~~Cenário "conta nova"~~ — feito na R8 (#38), no CI da integração.
7. Montar o envio de push no fomo-dev (função + segredos de desenvolvimento), com OK do Richard.
8. Limpeza periódica de capas órfãs no bucket `event-covers`.

## 3. Pendências operacionais (👤 Richard)
| # | Ação | Destrava |
| --- | --- | --- |
| 1 | Segredo `FOMO_DEV_DB_URL` no GitHub | importar 9.102 lugares no fomo-dev |
| 2 | Aprovar migrações de produção (seção 4) | salvar lugar, base, eventos, limite de mensagens |
| 3 | SMTP próprio no Supabase (ex.: provedor com plano grátis) | recuperação de senha e confirmação de e-mail para todos |
| 4 | Ligar "leaked password protection" no Auth (se o plano permitir) | advisor de segurança |
| 5 | Backup (seção 7) | recuperação de desastre |
| 6 | Conta Expo + `eas init`; Firebase (FCM v1) e chave APNs na EAS | builds nativos e push no app |
| 7 | Apple Developer (US$ 99/ano) e Google Play (US$ 25 uma vez) | lojas — **decisão de custo** (regra atual: custo zero) |
| 8 | Domínio definitivo (hoje `fomo-ten-tau.vercel.app`) | links universais e marca |
| 9 | Abrir o Preview no celular e testar | sair do nível L |
| 10 | Fechar #5, #11, #12 (substituídos) | limpeza |

## 4. Migrações pendentes em produção (todas com rollback testado)
| Ordem | Arquivo | PR | fomo-dev |
| --- | --- | --- | --- |
| 1 | `20261224000100_base_places` | #9 | aplicada |
| 2 | `20261225000100_saved_venues` | #26 | — |
| 3 | `20261226000100_base_places_revisao` | #28 | aplicada |
| 4 | `20261227000100_app_events_share` | #36 | — |
| 5 | `20261228000100_seguranca_r7` | #37 | — |
| 6 | `20261229000100_push_nativo` | #38 | — (aplicar **antes** de publicar a nova `push-dispatch`) |
Procedimento: `schema-diff --expect` → retrato antes → `apply_migration` (MCP) → retrato depois → `--verify-compact` → manifesto.

## 5. Dependências de credenciais
- Apple Team ID → `APPLE_TEAM_ID` (gera `apple-app-site-association`).
- Impressão digital do certificado Android (EAS/Play) → `ANDROID_CERT_SHA256` (gera `assetlinks.json`).
- `FOMO_DEV_DB_URL` (GitHub) para importar a base no fomo-dev.
- Nenhum segredo vai para o cliente: `verify-bundle.mjs` e `nativo.test.mjs` conferem.

## 6. Riscos de lançamento
| Risco | Impacto | Mitigação |
| --- | --- | --- |
| Sem backup automático | perda total de dados | seção 7 |
| E-mail padrão do Supabase | ninguém de fora recupera senha | SMTP próprio (👤) |
| Projeto grátis pausa após 1 semana sem uso | app fora do ar | uso contínuo no beta; plano pago se precisar |
| Base com ~10% de erro no centro | lugar errado no mapa | rótulo "segundo a base", regra `nome_nao_noturno`, revisão |
| Nada testado em aparelho | defeito só visto no celular | sprint de aparelhos antes do beta |
| Mapa sem GPU no laboratório | números pessimistas | medir em Android intermediário |
| Spam de mensagens | abuso | migração R7 |

## 7. Plano de backup (custo zero)
1. Job agendado no GitHub Actions, 1×/dia: `pg_dump` de produção com uma credencial **somente leitura** (👤 criar).
2. Criptografar com a **chave pública** do dono (`age`); só a chave privada do dono abre.
3. Guardar fora do repositório público (ex.: Google Drive do dono via upload manual semanal, ou artefato privado
   num repositório privado). **Nunca** artefato sem criptografia em repositório público.
4. Mensal: restaurar o backup no fomo-dev e rodar os testes do banco (prova de que o backup funciona).

## 8. Checklist de beta (10–20 pessoas)
- [ ] Migrações 1–5 aplicadas e conferidas; merges na ordem de `INTEGRACAO.md`
- [ ] SMTP próprio; cadastro, login, recuperar senha e excluir conta testados por uma pessoa real
- [ ] Preview e produção abertos em iPhone (Safari + instalado) e Android (Chrome)
- [ ] Push web testado no PWA instalado (iPhone e Android)
- [ ] Base revisada no centro e publicada (ou decisão de lançar só com os 69 curados)
- [ ] Backup diário funcionando e uma restauração testada
- [ ] Moderadores escalados nas noites do beta; canal de feedback (`/feedback`)
- [ ] Métricas: abrir mapa, buscar, abrir ficha, Tô aqui, relato, compartilhar
- [ ] Critério de saída: 3 noites com relatos reais; zero erro grave; tempo até o primeiro pin < 3 s num Android intermediário

## 9. Checklist de publicação nas lojas
- [ ] Conta Expo, `eas init`, builds internos (Android APK/AAB, iOS TestFlight)
- [x] Push nativo implementado (R8) · [ ] testado em aparelho
- [ ] Android: teste fechado com ≥ 12 testadores por 14 dias seguidos (conta pessoal nova; confirmado em 25/12)
- [ ] Links universais publicados (arquivos gerados com as credenciais) e testados
- [ ] Ícones, splash e capturas de loja (iPhone 6,7"/6,5", Android)
- [ ] Política de privacidade em URL pública; formulário de dados (Google) e "nutrition labels" (Apple)
- [ ] Exclusão de conta no app (✅ #36) e URL para pedido de exclusão (Google exige também fora do app)
- [ ] Conta de teste para a revisão da Apple (sem senha em documento público)
- [ ] Classificação etária (vida noturna, álcool: provável 17+/18+)

## 10. Plano de reversão
- **App/web:** `git revert` do merge na `main` → Vercel publica a versão anterior em ~2 min.
- **Banco:** cada migração tem `supabase/rollback/*.rollback.sql` testado; aplicar com o mesmo procedimento.
- **Base de lugares:** apagar `public/lugares/base.json` desliga a camada inteira.
- **Nativo:** builds anteriores continuam nas lojas; EAS Update só depois de configurar canais (`eas.json` já tem).
- **Dados:** restaurar o backup do dia (seção 7) — só existe depois do backup estar ligado.

## 11. Sequência até o lançamento
1. Operação: merges + migrações + SMTP + backup + base no fomo-dev.
2. Aparelhos: Preview no celular, correções, medição real.
3. Beta fechado web/PWA (10–20 pessoas, 3 noites).
4. Nativo: contas, builds internos, push nativo, links universais.
5. Lojas: TestFlight/Play interno → revisão → publicação.
6. Abertura pública com a base revisada.
