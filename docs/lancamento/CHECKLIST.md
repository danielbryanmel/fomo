# Checklist técnico de lançamento (25/12/2026)

Legenda: ✅ feito e verificado · 🟡 parcial · ❌ falta · 👤 depende do dono.
Produção consultada em 25/12 (só leitura): 16 perfis, 69 lugares ativos, 4 inscrições de push, 67 eventos de uso em
7 dias, 0 erros de cliente em 7 dias, 21 jobs agendados, 0 tabelas públicas sem RLS.

## 1. Dependências de produção
- ✅ Vercel (PWA) e Supabase (`eecdustglctcjirfbsrr`, PostgreSQL 17), planos grátis.
- 🟡 Tiles do mapa: OpenFreeMap (sem chave, sem SLA). Se cair, o mapa fica sem fundo mas pins e lista funcionam. 👤 Decidir se aceita esse risco.
- ✅ Overture (base de lugares): arquivo estático no próprio app; nenhuma chamada externa em tempo de uso.
- ❌ Plano grátis do Supabase pausa o projeto após 1 semana sem atividade (risco baixo com uso real; alto num lançamento morno).

## 2. Migrações pendentes
- ❌ `base_places` (B2), `saved_venues` (R4), `base_places_revisao` (B3). Ordem e dependências em `INTEGRACAO.md`. 👤 Aprovar cada uma.
- ✅ Procedimento: `schema-diff --expect` → retrato antes → `apply_migration` → retrato depois → `--verify-compact` → manifesto. Usado com sucesso no fomo-dev (B3).

## 3. Configuração de ambiente
- ✅ Preview nunca fala com produção (`check-env.mjs` + job "Build de Preview só com o fomo-dev").
- ✅ Nenhum segredo no cliente (bundle verificado por `verify-bundle.mjs`).
- 👤 `FOMO_DEV_DB_URL` (segredo do GitHub) para importar a base no fomo-dev.
- 🟡 `EXPO_PUBLIC_SITE_URL` precisa estar definido no build nativo (links de compartilhamento); na web usa o próprio endereço.

## 4. Push
- ✅ Web Push (VAPID) com `push-dispatch` e jobs (`fomo_push_dispatch`, `fomo_nudge_*`, `fomo_live_ask`, `fomo_nearby`).
- 🟡 iPhone: push só funciona com o app **instalado na tela inicial** (iOS 16.4+). Precisa de aviso na hora de pedir permissão.
- ❌ App nativo: sem `expo-notifications`; push nativo não existe.
- ❌ Não testado em aparelho real nesta sessão.

## 5. Privacidade e permissões
- ✅ Termos aceitos no servidor antes de publicar/registrar presença (`terms_gate`).
- ✅ Check-in padrão "amigos"; amigos lá agora só com check-in visível; some em 3 h.
- ✅ Localização: uma leitura por ação, nunca em segundo plano (`ACCESS_BACKGROUND_LOCATION` bloqueado no Android).
- ✅ Analytics com opt-out (`app_events_optout`) e lista fechada de eventos.
- 🟡 Compartilhar (novo, #34): texto mostra só o que a própria pessoa contou; ninguém é marcado.

## 6. Segurança e RLS
- ✅ RLS em todas as tabelas públicas (0 sem RLS); regras em RPCs `SECURITY DEFINER`; helpers no schema `private`.
- 🟡 Advisors (25/12): `function_search_path_mutable` em 4 funções (`unaccent_text`, `style_regex`, `matches_prefs`, `km`) —
  corrigir com migração e teste; `pg_net` no schema `public`; `report_client_error` executável por `anon` (intencional:
  erros de quem ainda não entrou; conferir limite de tamanho e taxa).
- 👤 "Leaked password protection" desligado no Auth — ligar no painel se o plano permitir.
- ✅ 73 avisos "função SECURITY DEFINER executável por authenticated" são a arquitetura (cada RPC checa permissão); cobertos pelos 544 testes do banco.

## 7. Desempenho
- ✅ Mapa: canvas no máximo em 2x (#29): tela 3x 11 → 19,5 fps no arraste (CPU 4× mais lenta, GL por software).
- ✅ 8.771 lugares da base: mesmo fps de 0 lugares; busca local < 40 ms.
- ❌ Nenhuma medição em celular real (intermediário Android e iPhone). 👤 Passo obrigatório antes de abrir.
- 🟡 JS inicial 4,1 MB sem compressão; primeiro pin em ~2,1 s (CPU 4×).

## 8. Monitoramento de erros
- ✅ `client_errors` + `report_client_error` + limpeza agendada (`fomo_purge_client_errors`). 0 erros em 7 dias (pouco uso).
- ❌ Sem alerta: ninguém é avisado quando os erros sobem. Proposta: o resumo semanal da moderação incluir a contagem.

## 9. Analytics
- ✅ `app_events` (mapa aberto, busca, cartão, relato, check-in, salvar, map_ready) com opt-out e limpeza.
- ❌ Compartilhar e busca na base não têm evento (lista fechada; precisa de migração).

## 10. Backup e recuperação
- ❌ **O plano grátis do Supabase não tem backup automático.** Hoje uma migração errada ou um `delete` acidental não tem volta.
- Proposta (custo zero): job agendado no GitHub Actions com `pg_dump` **criptografado com a chave pública do dono** (age/gpg)
  e guardado fora do repositório público (o repositório é público: artefato sem criptografia seria vazamento). 👤 Precisa
  de uma credencial de leitura do banco como segredo e da chave pública. Testar a restauração no fomo-dev.

## 11. PWA e instalação
- ✅ Manifesto (nome, ícones 192/512 e maskable, standalone, pt-BR) e `sw.js`.
- 🟡 Instalação no iPhone é manual (Compartilhar → Adicionar à Tela de Início); não há prompt. Telas de ajuda existem ("Abra no celular e use Adicionar à tela inicial").
- ❌ Funcionamento offline não verificado (o `sw.js` é de push).

## 12. Testes em iPhone e Android
- ❌ Nenhum nesta sessão (a rede da sessão não abre a Vercel). Roteiro mínimo: abrir, permitir localização, buscar,
  salvar, Tô aqui → relato, compartilhar, instalar na tela inicial, push. iPhone (Safari) e Android (Chrome), escuro e claro.

## 13. Plano de rollback
- Código: `main` = deploy; reverter = `git revert` do merge e push (Vercel publica o anterior em ~2 min). Cada PR da ordem
  de integração é pequeno o bastante para ser revertido sozinho.
- Banco: toda migração pendente tem arquivo em `supabase/rollback/` testado (`rollback.test.mjs`).
- Base de lugares: apagar `public/lugares/base.json` desliga a camada inteira.
- Demonstração: `private.set_demo(false)` já está desligado em produção.

## PWA → app nativo (o que falta; não iniciar sem motivo)
| Falta | Esforço | Motivo para fazer |
| --- | --- | --- |
| Push nativo (`expo-notifications`, APNs/FCM, tabela de tokens, envio no `push-dispatch`) | médio | push no iPhone sem instalar PWA |
| Camada de base e busca na base no `react-native-maps` (hoje só web) | alto | mapa nativo igual ao web |
| Compartilhamento: `EXPO_PUBLIC_SITE_URL` e links universais (`apple-app-site-association`, `assetlinks.json`) | baixo | links abrem o app |
| Contas de loja, revisão da Apple/Google, política de privacidade nas lojas | médio | distribuição |
**Recomendação:** continuar PWA até haver uso real semanal; o motivo técnico mais forte para o nativo é o push no iPhone.
