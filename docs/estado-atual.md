# FOMO — estado atual (06/12/2026)

## 1. O que é o FOMO

O FOMO mostra **onde a noite está acontecendo agora** e ajuda a galera a decidir para onde ir, combinar o rolê com os amigos e registrar a noite.

- **Público:** jovens adultos de São Paulo que saem à noite (bares, baladas, samba, shows).
- **Proposta:** mapa ao vivo com lotação e "vibe" relatadas pela própria galera, check-ins, stories e posts do rolê, grupos para combinar a saída, e reputação (níveis, selos, Hall da Fama).
- **Momento:** beta fechado com amigos. Tudo no plano grátis (custo zero).
- **Papéis:** eu (Richard Daniel, "dank") sou o fundador. Há 6 moderadores entre os primeiros usuários.

## 2. Stack e infraestrutura

- **App:** Expo SDK 58 + Expo Router (rotas em `src/app/`), TypeScript, React 19.3, React Native 0.88, react-native-web.
- **Formato atual:** PWA (app web instalável), publicado na Vercel (`fomo-ten-tau.vercel.app`). Push na `main` do GitHub = deploy automático.
- **Mapa:** MapLibre GL no web (react-native-maps reservado para nativo).
- **Backend:** Supabase (Postgres + Auth + Storage + Edge Functions + pg_cron + pg_net).
- **Segurança:** RLS em todas as tabelas; regras de negócio em funções `SECURITY DEFINER` no servidor; helpers no schema `private`. O cliente nunca define XP, pontuação, check-in ou nota: o servidor calcula. Nenhuma chave secreta no cliente.
- **Edge Functions:** `push-dispatch` (envia Web Push com VAPID) e `login-username` (login por @ em vez de e-mail).
- **Vercel API:** `api/og.js` gera prévias (Open Graph) para links de convite compartilhados no WhatsApp.
- **Lugares fora da curadoria:** Photon/OpenStreetMap (grátis) para achar bares e baladas por perto.
- **Arquitetura do cliente:** camada de repositórios com duas implementações, Supabase (produção) e Mock (desenvolvimento e testes offline), com a mesma interface.
- **Qualidade:** 36 migrações SQL; 346 testes automatizados do banco (PGlite) cobrindo regras e privacidade, também validados em PostgreSQL 17.12 (versão de produção); CI no GitHub Actions com `tsc` + testes do banco a cada push; comparador de schema migrações × produção (`scripts/schema-diff.mjs`); registro de erros do cliente na tabela `client_errors`. Lint ainda não configurado (entrega 0.2 do FOMO 2.0).

## 3. Telas (rotas)

**Abas:** Explorar (mapa), Feed, Publicar (+), Quero ir (salvos), Perfil.

**Demais telas:** login e escolha de @; onboarding; página do rolê (`event`); página do lugar (`venue`); check-in; relato de lotação (`report`); avaliação (`review`); "Tô aqui" (`aqui`); sugerir rolê; story (ver e criar); post e criar post; perfil de outra pessoa (`u/[username]`); seguidores/seguindo; pessoas (sugestões + Hall); Hall da Fama; reputação; retrospectiva do ano; resumo da noite (`recap`); memórias; grupos (criar e ver); mensagens (lista, conversa, novo grupo); convite (`convidar`, `convite/[id]`); notificações; preferências; configurações; métricas (beta); moderação; feedback; termos (`legal`); design system.

## 4. Funcionalidades em produção

### Descobrir
- **Mapa ao vivo:** pins por rolê/lugar com lotação (Vazio, Tranquilo, Cheio, Lotado), filtros por categoria (Festas, Bares, Shows…), busca, "Perto de você", painel "Agora perto de você" e contagem de lugares bombando.
- **Status ao vivo ponderado:** a lotação vem dos relatos da galera, com peso maior para relatos recentes e de quem tem mais reputação; basta 1 relato para aparecer.
- **69 lugares curados** em São Paulo, com fonte e data de conferência; ponto aproximado sinalizado quando só se sabe a rua.
- **Página do lugar:** próximos rolês, "Tô aqui · fazer check-in", como chegar, sugerir rolê, capa e "Fotos da galera aqui" (posts com foto dos rolês daquele lugar, respeitando quem pode ver), crédito "Colocado no mapa por @…" e botão de moderação para tirar do mapa.

### Estar no rolê
- **"Tô aqui":** check-in em qualquer lugar. Mostra rolês a até 400 m, lugares do FOMO a até 500 m e bares/baladas do OpenStreetMap por perto. Se o lugar não existir, a pessoa cria na hora. Regras no servidor: precisa estar a até 600 m, sem duplicar (mesmo nome a 80 m ou mesmo id do OSM), limite de 10 lugares por dia, moderadores avisados.
- **Abrir a noite de um lugar:** sem rolê marcado, o check-in cria a "noite" daquele lugar automaticamente.
- **Cartão "Tá no X?" no mapa:** das 18h às 5h, a até 100 m de um lugar e com GPS bom, oferece check-in num toque (some por aquela noite se fechar).
- **Depois de postar um story à noite** sem marcar rolê, o app pergunta onde a pessoa está.
- **Relato de lotação** em 3 toques e **avaliação** do rolê por aspectos, com estrelas que aceitam meia nota (tocar ou arrastar).
- **Check-in** com visibilidade padrão "amigos".
- **"Cheguei bem":** avisa os amigos que chegou em casa.

### Social
- Seguir (perfis públicos e privados com pedido), bloquear, denunciar.
- **Feed** de posts com fotos, curtidas, comentários e salvos.
- **Stories:** visualizador com pausa ao segurar, fechar arrastando para baixo, reações com emoji, curtidas, visualizações e destaques; stories expirados vão para **Memórias**.
- **Mensagens** diretas e em grupo.
- **Grupos de rolê:** convite, resposta (vou / não vou; quem aceita já fica com o rolê em "Quero ir"), enquetes e localização compartilhada temporária (apagada a cada 30 min).
- **Convite por link** com prévia bonita no WhatsApp e resposta "vou / não vou".
- **Sugestões de pessoas** (sem perfis de demonstração).

### Reputação e retenção
- **XP e níveis** (até "Lenda"), conquistas, selos no perfil: Hall da Fama, Rolê nº 1 da noite, Embaixador, **Desbravador** (quem colocou lugar no mapa e ele ficou 7 dias no ar).
- **Hall da Fama** com vitrine; **retrospectiva do ano**; **resumo da noite** (recap no dia seguinte).
- **"Primeiros passos"** no perfil: foto, notificações, seguir 3 pessoas, gostos e 1º check-in.
- **Preferências:** gostos (categorias) e aviso de rolês perto.

### Notificações (Web Push)
Tipos: mensagem, seguir, pedido aceito, curtida, comentário, curtida em story, convite de grupo, resposta a convite (vai / não vai), enquete, chegou bem, lembrete de rolê (2 h antes), resumo da noite, rolê aprovado, conquista, subiu de nível, selo novo, moderação (lugar novo e sugestão de rolê) e "Como tá aí?".
- Ao tocar, cada notificação abre o lugar certo (perfil, rolê, grupo, Memórias se o story expirou).
- Limitação do iOS: o push sempre mostra "de FOMO" e PWAs no iOS não aceitam botões de ação na notificação.

### Rotinas automáticas (pg_cron)
- Envio de push a cada minuto.
- Lembretes de rolê e "Como tá aí?" a cada 10–15 min.
- Aviso de rolês perto à noite.
- Cutucadas de quinta, sexta e sábado à noite.
- Resumo da noite e "Rolê nº 1 da noite" pela manhã.
- Selo Desbravador diário.
- **Resumo semanal para moderadores** (domingo, 18h).
- Fechamento do Hall da Fama no ano novo.
- Limpezas: stories, erros e localizações.

### Moderação e operação
- Fila de sugestões de rolê (aprovar ou recusar), moderadores avisados a cada sugestão e lugar novo.
- Tirar lugar do mapa.
- **Painel de métricas do beta.**
- Banner de atualização do app.
- Banner de instalar o PWA.
- Detalhamento de erros (arquivo, linha, se é app instalado ou navegador).
- **Conteúdo de demonstração** (bots, rolês e posts falsos) **desligado em produção** de forma reversível; continua existindo no modo Mock.

## 5. Números reais de produção (6/12/2026, sem contar perfis de demonstração)

| Métrica | Valor |
|---|---|
| Usuários reais | 8 (1 novo nos últimos 7 dias) |
| Com foto de perfil | 3 de 8 |
| Com push ativado | 3 de 8 |
| Moderadores | 6 |
| Lugares ativos | 69 (0 criados pela comunidade até agora) |
| Check-ins reais | 1 no total (0 nos últimos 7 dias) |
| Relatos de lotação reais | 0 |
| Posts reais | 2 |
| Stories reais | 6 |
| Sugestões de rolê pendentes | 1 |
| Erros de cliente (3 dias) | 0 |

**Leitura:** a base técnica está sólida, mas o uso real ainda é muito baixo. O ciclo que alimenta o mapa (check-in → relato de lotação) praticamente não aconteceu. As últimas entregas ("Tô aqui", criar lugar na hora, cartão de check-in por proximidade, pergunta depois do story) atacam exatamente isso, mas ainda não foram testadas por usuários numa noite de verdade.

## 6. Ideias que já estão na fila (ainda não feitas)

1. **Top 5 da semana:** ranking de lugares por check-ins e relatos.
2. **Lugar "Confirmado pela galera":** após 3 check-ins de pessoas diferentes, o ponto fica exato e dispensa moderação.
3. **"Quem tá aqui agora":** na página do lugar, amigos com check-in nas últimas 3 h, respeitando a privacidade.
4. **Lembrete de relato:** 40 min depois do check-in, push "Como tá o X agora?" com resposta em 3 toques.

## 7. Restrições que qualquer sugestão precisa respeitar

- Custo zero (planos grátis de Supabase, Vercel e OpenStreetMap).
- PWA primeiro; app nativo só depois de validar uso.
- Nada de lógica de pontuação ou reputação confiando no cliente.
- Privacidade: check-in padrão só para amigos; nunca expor localização exata de pessoas.
- Time pequeno: sugestões precisam ser implementáveis em dias, não meses.

---

