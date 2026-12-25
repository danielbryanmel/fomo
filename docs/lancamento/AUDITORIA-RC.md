# Auditoria para Release Candidate (25/12/2026)

Base: integração `fomo2/integracao-r` (#23) com todos os PRs abertos, incluindo #36 (sprint RC).
"Funciona" aqui significa **testado no laboratório** (build de demonstração local, sem Supabase) ou **coberto por
testes do banco**. Nada disto foi validado em produção, em aparelho real ou com usuários.

## 1. Rotas (43)

| Grupo | Rotas | Estado |
| --- | --- | --- |
| Abas | Explorar (mapa), Feed, Publicar, Quero ir, Perfil | lab ✅; Quero ir/Lugares depende da migração R4 |
| Lugar e rolê | venue/[id], event/[id], checkin/[id], report/[id], review/[id], aqui, suggest | lab ✅ (presença: 13 casos de erro) |
| Social | messages, messages/[id], messages/new-group, group/new, group/[id], people, u/[username], connections/[username], post/[id], story/[id] (id do **autor**), story/new, notifications | lab ✅ (render + aceitar seguidor) |
| Conta | (auth)/login, (auth)/username, onboarding, settings, preferencias, **excluir-conta (nova, #36)**, legal, feedback | login/cadastro **não testados** (exigem conta real; não digito senhas) |
| Crescimento | convidar, convite/[id], hall, reputation, retrospectiva, recap/[username], memories | lab ✅ ("Eu vou" no convite) |
| Moderação/interno | moderation, metricas, design-system, +not-found | lab ✅ |

Varredura automática: **32 rotas × 360/390/768 px × 2 temas = 192 telas, 0 problemas** (axe sério/crítico, alvo < 44 px,
rolagem lateral). Antes desta sprint, 7 rotas estavam fora da varredura (compose, group/new, messages/new-group,
reputation, retrospectiva, story/new, excluir-conta).

## 2. Funcionalidades

**Completas no código e testadas (lab/banco):** mapa vivo com relatos, base de lugares (Preview), busca (curados + base),
ficha, Tô aqui → relato, salvar lugar*, compartilhar lugar e "Chamar a galera", feed Agora, perfil, mensagens, grupos,
stories, notificações, convites, termos no servidor, exclusão de conta**.
\* depende da migração `saved_venues`. \*\* tela nova; função de servidor já em produção.

**Parciais:**
- Base de lugares: 8.771 no `base.json` (Preview); **0 no fomo-dev** (falta `FOMO_DEV_DB_URL`); revisão humana não feita.
- Push: só Web Push; iPhone só com o PWA instalado; nativo inexistente.
- Analytics: compartilhar e abrir lugar da base dependem da migração `app_events_share` (preparada).
- Nativo: pacotes Android/iOS compilam; nenhum build da EAS, nenhum aparelho.
- Tema escolhido não é guardado no app nativo (só na web).

**Só visuais ou simuladas:** nenhum botão sem ação encontrado (os dois `onPress` vazios são de botões desabilitados).
Dados de demonstração só no modo laboratório (marcados com `DemoTag`/"DEV · mock"); demonstração desligada em produção.

## 3. Duplicações

- Dois textos legais: `features/legal/texts.ts` (aceito no cadastro) e `app/legal.tsx` (página). Divergiam sobre excluir
  conta — **corrigido no #36**. Recomendação: a página passar a renderizar `texts.ts` (uma fonte só).
- Dois geradores de `base.json` (B2c piloto e B3 cidade): aposentar o B2c após o #28.
- Mapa web (MapLibre) e nativo (react-native-maps) são implementações diferentes: base e busca na base só na web.

## 4. Acessibilidade

Feito: 44 px em todas as 32 rotas, interruptores como linha inteira, pins com nome real, catraca no CI.
Falta: VoiceOver/TalkBack reais; ordem de foco no mapa (pins não recebem foco do teclado; a lista da folha é o caminho
acessível equivalente).

## 5. Segurança e privacidade

- RLS em todas as tabelas públicas; 548 testes do banco (PGlite) e PostgreSQL 17 no CI.
- Advisors de produção: 4 funções com `search_path` mutável, `pg_net` no schema `public`, "leaked password protection"
  desligado (👤 painel). Os 73 avisos de RPC `SECURITY DEFINER` são a arquitetura.
- **Corrigido no #36:** exclusão de conta no app (LGPD; exigência das lojas).
- **Risco aberto:** sem backup automático no plano grátis.
- Comentários públicos do GitHub: só agregados (decisão de 24/12).

## 6. Desempenho

Mapa com 8.771 lugares: igual a 0 lugares (19–20 fps no arraste, CPU 4×, GL por software); tela 3x 11 → 19,5 fps (#29);
busca local < 40 ms. JS inicial 4,1 MB. **Nenhuma medição em aparelho.**

## 7. Banco e migrações

Pendentes em produção: `base_places` (B2), `saved_venues` (R4), `base_places_revisao` (B3), `app_events_share` (RC).
B2 e B3 aplicadas no fomo-dev. Todas com rollback testado.

## 8. Distância até as lojas

| Item | Estado |
| --- | --- |
| Expo SDK 58, Expo Router, Hermes | ✅ pacotes Android e iOS compilam (CI) |
| EAS | 🟡 `eas.json` pronto (#36); falta `eas init` (conta Expo, `owner`/`projectId`) 👤 |
| Builds iOS/Android | ❌ nenhum build real; Apple Developer e Google Play 👤 |
| Permissões | ✅ localização só em uso, sem segundo plano; textos em português |
| Push nativo | ❌ sem `expo-notifications`, APNs/FCM e tabela de tokens |
| Deep links | 🟡 `scheme: fomo`; faltam links universais (`apple-app-site-association`, `assetlinks.json`) |
| Autenticação | ✅ sessão em SQLite no nativo (`expo-sqlite/localStorage`); login nativo não testado |
| Armazenamento | ✅ preferências e sessão persistem (SQLite); tema só na web |
| Navegação | ✅ Expo Router comum às plataformas |
| Componentes | 🟡 mapa nativo sem base e sem busca na base; câmera dupla (traseira + frontal) só na web — no nativo abre a câmera do sistema com uma foto (`DualCamera.tsx`) |
| Exclusão de conta no app | ✅ #36 (exigência da Apple) |
| Web × aparelho | ❌ nada testado em aparelho |

**Não está pronto para publicação nas lojas.**
