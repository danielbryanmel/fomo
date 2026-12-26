# R3 · Ficha do lugar — auditoria, proposta e estrutura inicial

Branch `fomo2/r3-ficha-lugar`, criada a partir da R2a (07fead2), **separada da R1.1** (não depende dela).
Sem migração, sem produção, sem dado real. Capturas = build de laboratório (dados de demonstração).

## 1. Auditoria da ficha atual (R2a)

| Ponto | Situação | Problema |
| --- | --- | --- |
| Identidade | selo branco "Bar", nome, endereço | Selo fora do R0 (raio 6 e fonte 12 literais); sem bairro; sem o ícone de categoria que o pin e o cartão do mapa usam (quebra a continuidade pin → cartão → ficha) |
| Estado atual | `VenueNowBlock` (1.1) — bom, honesto, com idade e "pode ter mudado" | Estado vazio único ("Sem relato agora") para situações diferentes: rolê acontecendo sem relato ≠ lugar quieto ≠ relato abaixo do mínimo |
| Amigos | `VenueFriendsNow` dentro do bloco | Aparece "Nenhum amigo seu fez check-in aqui agora" em **todo** lugar — ruído que faz o app parecer vazio |
| Ação principal | "Tô aqui · fazer check-in" no meio da rolagem | Some ao rolar; disputa com "Como chegar"/"Sugerir rolê" do mesmo tamanho |
| Fotos | `PostGrid` só se houver | ok |
| Próximos rolês | lista ou texto vazio | ok; "Sugerir rolê" estava longe |
| Fonte | "Lugar conferido em…" + "Ver fonte" no fim | Não diferencia lugar da equipe × lugar sugerido pela galera |
| Código | 157 linhas, carregamentos em `useAsync` | `rgba(0,0,0,.25)` e `#fff` literais na capa |

## 2. Dados que já existem (sem migração)

| Necessidade da ficha | Fonte real | Observação |
| --- | --- | --- |
| Estado agora (lotação, vibe, fila, som, idade, pessoas, confiança) | `venue_live` → `VenueNow.live` | validade e relógio do servidor |
| Linha da noite | `venue_live.timeline` (horas com relato, 12 h, 1 voto por pessoa/hora) | só horas com relato; nada interpolado |
| Gente com check-in agora | `VenueNow.checkinsNow` (≥ 3) | abaixo de 3 é null por privacidade |
| Amigos lá agora / eu lá | `venue_friends_now` | só check-in visível para mim |
| Rolê acontecendo agora | `upcomingEvents` + `isHappeningNow` | |
| Fotos da galera | posts com foto dos rolês do lugar (`recentEventIds` + `posts.listByEvents`) | respeita quem pode ver |
| Lugar sugerido pela galera | `credit` (quem colocou) + `sourceUrl` nulo | usado como "ainda não conferido" |
| Conferência | `checkedAt`, `sourceUrl`, `geoPrecision` | |

**Não existe hoje (e por isso não aparece):**
- *Aberto/fechado e horário:* não há campo confiável. Não mostrar é a decisão certa até existir fonte (Overture não traz horário confiável; Google Places está fora por licença).
- *Amigos que salvaram/frequentam o lugar:* "Quero ir" salva **rolês**, não lugares; frequência exigiria agregar check-ins passados por amizade. Precisa de RPC nova com regra de privacidade (proposta abaixo), não de UI.
- *Histórico de noites anteriores:* `timeline` cobre 12 h. Um "como costuma ser às sextas" exigiria agregação histórica — e com 0 relatos reais em produção, não teria o que mostrar agora.

## 3. Proposta: hierarquia e estados

Ordem: **quem é o lugar → o que dá para saber agora → gente → passado → futuro → de onde vem a informação**. Ação fixa no rodapé: **Tô aqui** (rosa, largura cheia) + "Como chegar" (ícone).

Estado principal (lógica pura em `src/features/venues/venueState.ts`, testada):

| Estado | Quando | O que a ficha diz |
| --- | --- | --- |
| `ao_vivo` | relato fresco com lotação liberada pelo servidor | lotação grande na cor, fatos, idade, pessoas, confiança; borda na cor da lotação |
| `confirmando` | relato fresco, mas abaixo do mínimo de pessoas | "Agora · falta confirmar" + "seu relato confirma" |
| `desatualizado` | relato passou do tempo fresco, ainda válido | mostra o último estado apagado + "pode ter mudado" |
| `role_sem_relato` | rolê no horário agora e ninguém contou | "Rolê acontecendo agora" em lima + convite para ser a primeira pessoa |
| `quieto` | nada acontecendo | "Sem relato agora… o lugar acende no mapa" |

Estados secundários (somam ao principal): **amigos/eu lá** (seção aparece só com gente), **linha da noite** (só com horas relatadas), **fotos** (só com fotos), **lugar ainda não conferido** (selo "Colocado pela galera · ainda não conferido" + texto em "Sobre").

Reaproveitado do R0/R1: `Text` (hero, label, small, section), `Button`, `IconButton`, `Skeleton`, `Appear`, `CategoryGlyph` (mesmo ícone do pin), `heatScale`, `VenueNowBlock`, `VenueFriendsNow`, `PostGrid`, `EventCard`. Nada novo de design system foi necessário.

## 4. O que foi implementado nesta branch

- `venueState.ts`: estado principal, textos, ordem das seções, regra de "não conferido".
- `VenueNowBlock`: usa o estado testado; rótulo do estado em cima; amigos antes da linha da noite; **some a seção de amigos quando vazia**; raios do R0.
- Ficha (`venue/[id].tsx`): cabeçalho com ícone de categoria + "Categoria · Bairro"; selo de não conferido; seções reordenadas; "Sugerir rolê" dentro do vazio de próximos rolês; "Sobre o lugar" com fonte, conferência, crédito e moderação; **"Tô aqui" fixo no rodapé**; capa sem cores literais.
- Testes: `scripts/r3-ficha.test.mjs` (7, no CI) + `scripts/lab/r3-ficha.py` (navegador).

Fora desta etapa (de propósito): linha da noite redesenhada (o mock não tem timeline e não quis inventar), "como costuma ser", amigos que frequentam, horário.

## 5. Testes

| Tipo | Resultado |
| --- | --- |
| `npx tsc --noEmit` | sem erros |
| `node --experimental-strip-types --test scripts/r3-ficha.test.mjs` | 7/7 |
| Navegador (390 px, 4 estados no escuro + 2 no claro, antes e depois) | axe sem violação séria/crítica nos 12; "Tô aqui" visível sem rolar nos 6 "depois" |
| 320 px | sem rolagem horizontal |
| Preview, aparelho físico, usuários | **não feitos** (Preview bloqueado nesta sessão) |

Estados `confirmando`, `desatualizado` e `role_sem_relato` estão cobertos pelo teste da lógica, mas **não foram vistos no navegador**: o modo demonstração não tem lugar nessas condições e não criei dado para isso.

## 6. Proposta de dados para depois (precisa de autorização; nada feito)

1. `venue_friends_history(p_venue)` — quantos amigos fizeram check-in visível aqui nos últimos 30 dias (só contagem, só amizade mútua, mínimo 2). Justificativa: "3 amigos seus já foram" é o motivo nº 1 para escolher um lugar e não expõe noites específicas.
2. Confirmação comunitária do lugar (já está na fila de ideias: "Confirmado pela galera" após 3 check-ins de pessoas diferentes) — derivável de `checkins`, sem tabela nova.

Evidências: `antes-depois.jpg`, `estados-escuro.jpg`, `claro-e-320.jpg`, `resultado-navegador.json`.
