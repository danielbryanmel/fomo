# Auditoria de privacidade e segurança — 19/12/2026, depois da 1.0 publicada

Fontes:
- consultas só de leitura em produção (`eecdustglctcjirfbsrr`);
- o Security Advisor do Supabase;
- os testes do repositório (PGlite e PostgreSQL 17.12);
- o pacote publicado.

Nenhum achado **crítico**, ou seja, nada que exponha senha, chave, localização exata ou conteúdo privado. Por isso a 1.0 seguiu.

| # | Achado | Nível | Estado em produção | Correção |
|---|---|---|---|---|
| 1 | **Colunas privadas de `profiles` legíveis por qualquer um.** Anônimo e conta logada leem `discreet_mode`, `invited_by`, `default_checkin_visibility`, `push_nudges`, `pronoun`, `is_moderator` e `username_changes` de todo mundo. 8 funções (`inbox`, `suggested_people`, `stories_tray`, etc.) devolvem o perfil inteiro de outras pessoas. | **Alto** | Aberto (já existia antes da 1.0) | **1.2** pronta (PR #3): permissão por coluna, `my_profile()`, filtro nas 8 funções e 29 testes negativos. Pré-voo: 0 divergências. |
| 2 | **Anônimo executa 7 funções SECURITY DEFINER antigas:** `event_presence`, `founder_spots`, `hall_of_fame`, `hall_showcase`, `night_ranking`, `profile_honors` e `venue_credit`. Saem contagens por rolê e honrarias de perfis sem login. | Médio | Aberto | **1.1** (`ao_vivo`) tira o anônimo delas; as telas que as usam exigem conta. |
| 3 | **Exclusão de conta não apaga os arquivos do Storage:** fotos de perfil (bucket público `avatars`) e mídias de posts e stories (`post-media`). Hoje há 0 arquivos órfãos, porque ninguém excluiu a conta ainda. | Médio (LGPD art. 16 e 18, VI) | Aberto | Proposta 1.3: `delete_my_account` passa a apagar os objetos do dono (`storage.objects` com `owner = uid`), com teste. |
| 4 | **Proteção contra senha vazada desligada** no Supabase Auth (checagem no HaveIBeenPwned). | Médio | Aberto | É configuração do painel do Supabase, e a ferramenta não alcança. Pode exigir plano pago; se existir no plano grátis, vale ligar. |
| 5 | **4 funções internas executáveis por anon e authenticated por herança:** `dispatch_push` e 3 de gatilho. O schema `private` não é exposto pela API. | Baixo | Aberto | **1.1** (`private_exec_hardening`). |
| 6 | **`search_path` não fixo em 4 funções auxiliares SECURITY INVOKER:** `unaccent_text`, `km`, `style_regex`, `matches_prefs`. Todas as SECURITY DEFINER têm o caminho fixo (conferido: 0 sem). | Baixo | Aberto | Migração pequena na 1.3 (`set search_path = ''` com nomes qualificados). |
| 7 | **Extensão `pg_net` no schema `public`.** | Baixo | Aberto | Recomendação do Supabase. Mover exige cuidado com os agendamentos, por isso fica para depois. |
| 8 | **Check-ins marcados como "público" legíveis sem login** (o RLS respeita a escolha da pessoa; o padrão é "amigos"). | Informativo | Por desenho | Considerar exigir conta para qualquer leitura de presença. |
| 9 | **Registros de uso (`app_events`).** | Informativo | Ok | Coluna `user_id` com exclusão em cascata junto com a conta (`ON DELETE CASCADE`). Limpeza de 90 dias agendada (`23 4 * * *`). Recusa em Configurações apaga na hora. Só identificadores (o servidor descarta frases e coordenadas, testado em produção). Nenhuma conta lê a tabela (42501). |
| 10 | **Exposição indireta de identidade no mapa.** | Informativo | Ok | Sem ids nem nomes nas respostas. Contagem de check-ins só a partir de 3 pessoas. Quem abriu a noite fica guardado à parte (`venue_night_openers`, ilegível para o app). |
| 11 | **LGPD — transparência.** | Informativo | Ok | A Política cita responsável e contato, base legal dos registros de uso, prazos e como recusar. Agente de pequeno porte: canal de contato sem encarregado formal (Resolução CD/ANPD nº 2/2022). Não substitui parecer jurídico. |

Outros pontos conferidos em produção:
- RLS ligado em todas as tabelas de `public` e `private` (0 sem RLS).
- 0 funções SECURITY DEFINER sem `search_path`.
- O pacote publicado não contém segredo, `service_role` nem JWT.

Ordem recomendada: **1.2 já** (achado 1) → 1.1 (achados 2 e 5) → 1.3 de higiene (achados 3, 6 e 7).
