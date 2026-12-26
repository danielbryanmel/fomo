# Auditoria de lançamento (R8, 25/12/2026)

Cada item tem **evidência**: o que foi rodado ou consultado, e quando. Os níveis são os do `MESTRE.md`:
C código · A teste automatizado · L laboratório · P Preview · D aparelho real · U usuários.
Produção e fomo-dev foram consultados **só para leitura** em 25/12 à noite.

**Classes**
- **P0**: bloqueia a publicação (abrir ao público na web ou mandar para as lojas).
- **P1**: precisa estar pronto antes do beta fechado. O beta vem antes da publicação, então na prática o P1 é o que se faz primeiro.
- **P2**: pode ficar para depois do lançamento.

## Fotografia de produção (25/12, só leitura)

| Medida | Valor |
| --- | --- |
| Perfis reais (fora os de demonstração) | 8 |
| Check-ins de pessoas reais, total | 1 |
| Logins nos últimos 7 dias | 1 |
| Pessoas com push ligado | 3 (4 inscrições) |
| Pushes na semana / entregues | 9 / 9 |
| Eventos de uso, 7 dias | 78 |
| Erros de tela registrados, 7 dias | 0 |
| Tabelas públicas sem RLS | 0 |
| Agendamentos ativos (cron) | 21 |
| Última migração aplicada | `20261224005257` (1.2 / private_exec_hardening) |
| Advisors de segurança | 4 funções com `search_path` mutável (corrigido na R7, não aplicada) · `pg_net` em `public` · 73 funções SECURITY DEFINER executáveis (arquitetura: as regras ficam em RPC) · proteção de senha vazada desligada · 11 tabelas com RLS e sem política (de propósito: ninguém do app lê) |

## Por área

| Área | Estado e evidência | Pendência | Classe | Quem |
| --- | --- | --- | --- | --- |
| Segurança / RLS | 0 tabelas sem RLS em produção. Suíte do banco com 574 testes: PGlite 574/574 e PostgreSQL real 574/574 (25/12). Toda função de escrita classificada nos termos (o CI quebra se aparecer uma sem classificação). **A** | Aplicar a R7 (limite de mensagens + 4 `search_path`) | P1 | Richard aprova, Claude aplica |
| Cadastro, login, sessão | Código e testes do servidor. Nunca testado de ponta a ponta por uma pessoa (o Claude não digita senha). **C A** | Uma pessoa real cria conta, sai, entra, troca o @ | P1 | Richard |
| Recuperação de senha | O app avisa "a recuperação por e-mail ainda não está ativa nesta versão de testes". O SMTP padrão do Supabase só entrega para o time do projeto. **C** | SMTP próprio (há planos grátis) e teste real | P1 (vira P0 na abertura pública) | Richard |
| Exclusão de conta | No app: tela + função no servidor (6 testes). **Página pública** sem login (exigência do Google Play): corrigida na R8. Antes dizia "modo demonstração" para quem não estava logado. Testada num build apontado para o fomo-dev, sem login: conteúdo certo e 0 violações sérias do axe nos dois temas. **C A L** | Teste real com uma conta descartável | P1 | Richard |
| Privacidade / LGPD | Texto legal em fonte única (`texts.ts`), com testes que impedem divergência e conferem que as promessas existem no app (excluir conta, foto sem GPS, senha vazada, 18+). `/legal` abre sem login (testado). Opt-out de métricas. Localização só em uso. **C A L** | Revisão por advogado. Formulários das lojas (ver `PREPARACAO-NATIVO-BETA.md`) | P0 (lojas) | Richard |
| Push web | **Funciona em produção:** 9 pushes na semana, 9 entregues; 3 pessoas com push. **U** (uso real, mínimo) | — | — | — |
| Push no app instalado | R8: token na mesma tabela, envio pela Expo, token morto apagado. 20 testes no banco, 10 de envio e cliente, `deno check` da função. **C A**. O fomo-dev **não tem** a função `push-dispatch` nem os segredos (consultado 25/12), então nenhum push é testável fora de produção hoje | `eas init`, FCM/APNs, migração + função no fomo-dev, teste em aparelho | P0 (lojas) | Richard (contas); Claude (fomo-dev, com OK) |
| Links universais | Arquivos gerados no build a partir de `APPLE_TEAM_ID` e `ANDROID_CERT_SHA256`; `app.json` com domínios e caminhos. Prévia do lugar no WhatsApp. **C A** | As duas credenciais; teste em aparelho | P2 | Richard |
| Mapa web | 192 telas (360/390/768 × 2 temas) com 0 problemas na catraca (25/12). Desempenho medido só com CPU simulada. **L** | Medir num Android intermediário | P1 | Richard (celular) |
| Mapa nativo | Compila (CI Android/iOS). Sem camada da base nem busca na base. Tema claro/escuro feito na R8. **C A** | Base no mapa nativo | P2 | Claude |
| Busca / base | Busca nos curados e na base (L). Base de 8.771 lugares só no Preview; 0 no fomo-dev, porque falta o segredo `FOMO_DEV_DB_URL`. Revisão humana não feita. **L** | Segredo, importação, revisão, ou decisão de lançar só com os 69 curados | P1 (decisão) | Richard |
| Desempenho | Laboratório sem GPU; números pessimistas. **L** | Medir em aparelho | P1 | Richard |
| Acessibilidade | 0 violações sérias/críticas do axe em 192 + 66 (conta nova) telas; alvos de 44 px com catraca no CI. **A L** | Leitor de tela real (VoiceOver/TalkBack) | P1 | Richard |
| Analytics | 78 eventos na semana; 0 erros de tela. Eventos de compartilhar dependem da migração RC. **U** (mínimo) | Aplicar `app_events_share` | P1 | Richard aprova |
| Backup | **Não existe.** Plano grátis sem backup automático; nada agendado. Plano definido no `MESTRE.md` §7 | Credencial só-leitura + chave pública `age` | **P0** | Richard |
| Configuração EAS | `eas.json` com 3 perfis; `appVersionSource: remote` e `autoIncrement` na produção. **Sem `projectId` e sem `owner`** no `app.json` (sem eles não há build nem token de push). R8: `usesNonExemptEncryption: false` (sem isso cada build do TestFlight pede declaração). **C** | `eas init` | P0 | Richard |
| Requisitos App Store | Exclusão no app ✅. Denunciar ✅ e bloquear ✅ (conteúdo gerado por usuários). Termos aceitos antes de publicar ✅ (servidor). Login só por e-mail, então "Entrar com Apple" não é obrigatório. Manifesto de privacidade: os módulos Expo trazem os seus; o do app não foi conferido. **C** | Conta Apple (US$ 99/ano), "nutrition labels", conferir o `PrivacyInfo.xcprivacy` do 1º build, classificação 17+ | P0 | Richard |
| Requisitos Google Play | URL pública de exclusão ✅ (R8). Exclusão no app ✅. Permissão de notificação (Android 13+) entra pelo plugin. **C L** | Conta Google (US$ 25), formulário de segurança de dados, teste fechado: conta pessoal criada depois de 13/11/2023 precisa de **≥ 12 testadores inscritos por 14 dias seguidos** na faixa fechada (a interna não conta) antes de pedir produção; conta de organização é isenta (confirmado na ajuda do Play Console em 25/12) | P0 | Richard |
| Estados vazios e erros | Laboratório · conta nova: 66 telas, 0 problemas. **Achou e corrigiu 2 defeitos:** card "Seu 2026 no rolê saiu" para quem não tem check-in (estava acontecendo em produção, em dezembro) e um link de 21 px no perfil vazio. Erros de rede cobertos no "Tô aqui" (13 casos). **A L** | — | — | — |
| Supabase grátis | Pausa após 1 semana sem uso. Hoje: 1 login em 7 dias | Uso contínuo no beta, ou plano pago | P1 | Richard |
| Proteção de senha vazada (Auth) | Desligada no painel. O app já confere a senha no Have I Been Pwned no próprio aparelho, mandando só o começo do código da senha | Ligar se o plano permitir | P2 | Richard |
| `event-covers` | Bucket sem política de apagar/atualizar: capa trocada vira arquivo órfão | Limpeza periódica | P2 | Claude |

## Resumo

- **P0 (7):** backup · `eas init` · contas Apple/Google e formulários de privacidade das lojas · manifesto de privacidade do iOS (conferir no 1º build) · push nativo testado em aparelho · teste fechado da Play · revisão jurídica do texto.
- **P1 (10):** migrações R4/RC/R7 · SMTP · cadastro/login/exclusão testados por pessoa real · Preview no celular · desempenho em aparelho · leitor de tela · decisão da base · uso contínuo do Supabase · moderadores escalados · analytics de compartilhar.
- **P2 (5):** links universais · base no mapa nativo · proteção de senha vazada · órfãos do `event-covers` · domínio definitivo.

Nenhum P0 se resolve com código: todos dependem de conta, credencial, aparelho ou decisão do Richard.
