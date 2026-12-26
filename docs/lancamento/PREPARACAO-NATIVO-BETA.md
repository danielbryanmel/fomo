# Preparação: primeiro build EAS, testes internos, push em aparelho, beta e a primeira noite (R8, 25/12/2026)

Tudo aqui está pronto para executar. Onde aparece 👤, é passo do Richard (conta, credencial, aparelho ou decisão).
O Claude não digita senha, não cria conta paga e não aplica nada em produção sem aprovação.

## 1. Primeiro build EAS

| # | Passo | Quem | Resultado esperado |
| --- | --- | --- | --- |
| 1 | `npx eas-cli@latest login` e `npx eas-cli@latest init` na pasta do app | 👤 | `app.json` ganha `owner` e `extra.eas.projectId`. Fazer commit desse diff (não tem segredo) |
| 2 | Android, push: no Firebase (grátis), criar o projeto e uma conta de serviço FCM v1; `eas credentials` → Android → *Push Notifications: FCM V1* → enviar o JSON | 👤 | O JSON fica só na EAS (nunca no repositório) |
| 3 | `eas build -p android --profile preview` | 👤 | APK instalável por link (perfil `preview`, distribuição interna) |
| 4 | iOS (precisa da conta Apple paga): `eas build -p ios --profile preview`. A EAS oferece criar a chave de push (APNs): aceitar | 👤 | Build para os aparelhos cadastrados; ou `production` + TestFlight |
| 5 | Depois do 1º build iOS: conferir o `PrivacyInfo.xcprivacy` gerado (o Claude lê o log/artefato) | Claude | Lista de "required reason APIs" coerente com o app |
| 6 | Pegar a impressão digital SHA-256 do certificado Android (`eas credentials`) e o Team ID da Apple → variáveis `ANDROID_CERT_SHA256` e `APPLE_TEAM_ID` na Vercel | 👤 | O build web passa a publicar `assetlinks.json` e `apple-app-site-association` (links universais) |

O que já está pronto e testado: `eas.json` (3 perfis, versão remota, auto-incremento na produção), plugins
(`expo-notifications` com ícone monocromático e canal `default`, localização só em uso, câmera, fotos), criptografia
isenta declarada, links universais no `app.json`, exportação Android/iOS verde no CI.

## 2. Testes internos (antes de qualquer pessoa de fora)

Mesmo roteiro no Android e no iPhone, com o build apontado para o **fomo-dev** (perfil `preview`).
1. Abrir pela primeira vez: introdução, permissão de localização só ao tocar em "perto de mim".
2. Criar conta, aceitar termos, trocar o @, sair, entrar.
3. Mapa: abrir, mover, tocar num pin, abrir a ficha, salvar, compartilhar (link abre o app se os links universais estiverem publicados; senão, o site).
4. Tô aqui → relato. Com a internet desligada: mensagem de erro clara e nada duplicado.
5. Tema: com o celular em claro, o app abre claro; em Configurações › tema, "Noite" reabre escuro. Stories continuam escuros.
6. Excluir conta (com uma conta descartável).
7. Anotar: tempo até o primeiro pin (cronômetro), travadas, textos cortados.

## 3. Push em aparelho

**Pré-requisito (o fomo-dev hoje não envia push):** consultado em 25/12, o fomo-dev tem os agendamentos, mas **não
tem** a função `push-dispatch` nem os segredos do envio. Com o OK do Richard, o Claude:
1. aplica `20261229000100_push_nativo` no **fomo-dev** (rollback testado; confere com `--verify-compact`);
2. publica a `push-dispatch` nova no fomo-dev;
3. gera um par VAPID **só para o fomo-dev** e o segredo do cron, gravados direto no Vault do fomo-dev (nunca no repositório nem em mensagem);
4. confere que a fila esvazia e que o retorno da função conta `sent`.

**Roteiro no aparelho** (duas contas: A no celular, B em outro aparelho ou no navegador):
| Passo | Evidência esperada (consulta só-leitura no fomo-dev) |
| --- | --- |
| A liga as notificações em Configurações | `push_subscriptions` com `kind = 'expo'` e a plataforma certa para A |
| B segue A | Push "começou a te seguir" chega em até ~1 min; o toque abre o perfil de B |
| App aberto | Banner aparece com o app aberto |
| A tira a permissão nos Ajustes e abre o app | O token de A some do servidor |
| A desinstala o app; B manda outra ação | No envio ou no recibo (até ~30 min), o token é apagado (`DeviceNotRegistered`) |
| A entra com outra conta no mesmo celular | O token passa para a conta nova (a anterior não recebe mais) |

Produção só recebe a migração e a função depois desse roteiro passar, e com aprovação. Ordem: **migração → função**
(a função antiga continua funcionando depois da migração; o contrário não).

## 4. Beta fechado

- **Web/PWA** para quem tem iPhone sem TestFlight. **Android pela faixa de teste fechado da Play.** Conta pessoal
  criada depois de 13/11/2023 precisa de **≥ 12 testadores inscritos por 14 dias seguidos** nessa faixa antes de pedir
  produção. O beta de 10–20 pessoas pode cumprir isso se durar 14 dias e usar a faixa *fechada*: a interna não conta.
  Conta de organização é isenta.
- **iPhone**: TestFlight interno (até 100 pessoas da equipe, sem revisão) ou externo (exige revisão rápida da Apple).
- Pré-condições: P1 da `AUDITORIA-LANCAMENTO.md` resolvidos (migrações R4/RC/R7, SMTP, cadastro testado por gente).
- Canal de retorno: `/feedback` no app + um grupo. Moderadores escalados nas noites.

## 5. Primeira noite de validação

**Quando:** uma sexta ou um sábado, entre 22h e 2h, com 2 moderadores e pelo menos 8 pessoas na rua em 3 lugares diferentes.

**Roteiro da noite**
1. 21h: conferir que o CI da `main` está verde e que não há erro de tela novo (`client_errors` da última hora).
2. 22h–2h: cada pessoa faz pelo menos um "Tô aqui" e um relato por lugar que visitar; um moderador acompanha a fila.
3. 2h: medir (consultas só-leitura, prontas abaixo).
4. No dia seguinte: 15 min de conversa com 3 pessoas (o que acharam, onde travou).

**Medidas** (produção, só leitura)
```sql
-- check-ins e relatos da noite (agregado, sem nomes)
select (select count(*) from public.check_ins where created_at between :inicio and :fim) checkins,
       (select count(*) from public.live_reports where created_at between :inicio and :fim) relatos,
       (select count(distinct event_id) from public.live_reports where created_at between :inicio and :fim) roles_com_relato;
-- funil: abrir mapa → abrir ficha → Tô aqui → relato → compartilhar
select name, count(*) from public.app_events where created_at between :inicio and :fim group by 1 order by 2 desc;
-- erros de tela
select count(*) from public.client_errors where created_at between :inicio and :fim;
```(Agregadas de propósito: nenhuma traz nome, @ ou coordenada.)

**Critério de sucesso:** ≥ 3 lugares com relato real que outra pessoa viu no mapa · 0 erro grave · tempo até o primeiro pin < 3 s
num Android intermediário · pelo menos uma pessoa diz que saiu de casa ou mudou de lugar por causa do mapa.

## 6. Rascunho dos formulários de privacidade das lojas

Tirado do texto que as pessoas aceitam (`src/features/legal/texts.ts`). Revisar antes de enviar.

| Dado | Coletado | Ligado à conta | Para quê | Opcional |
| --- | --- | --- | --- | --- |
| E-mail | sim | sim | conta | não |
| Nome, @, foto, bio, cidade | sim | sim | perfil | foto/bio/cidade sim |
| Fotos, posts, stories, mensagens | sim | sim | conteúdo do app | sim |
| Localização precisa | só em uso, quando a pessoa pede | só no grupo de rolê | perto de mim e confirmar presença: **não é guardada** (check_ins e live_reports não têm coordenada, conferido em produção 25/12). Guardada só se a pessoa compartilha com um grupo (`group_locations`), e apagada no fim da noite | sim |
| Uso do app (eventos) | sim | sim | métricas do produto | sim (opt-out em Configurações) |
| Diagnóstico (erros de tela, aparelho) | sim | sim | corrigir falhas | não |
| Token de notificação | sim | sim | notificações | sim |

Não vende dados; não usa para publicidade; não compartilha com terceiros além dos provedores (Supabase, Vercel e os
serviços de push: Apple, Google e Expo). Criptografado em trânsito. Exclusão no app e em URL pública
(`/excluir-conta`). Classificação etária: 18+ nos termos; nas lojas, a faixa mais alta por álcool e vida noturna.
