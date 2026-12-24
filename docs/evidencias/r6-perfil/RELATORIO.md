# R6 · Perfil: identidade e lugares primeiro, gamificação discreta

Branch `fomo2/r6-perfil`, a partir de `fomo2/visual-ajustes` (#22) — irmã da R5 (Feed), não empilhada sobre ela. O perfil já foi tocado pela A11y (#19). Sem banco.

Protótipos de referência: **V2Perfil** (identidade, meu mapa, listas, selos recolhidos) e **Perfil** v1. Listas ficaram de fora: não existem no banco (precisam de migração).

## Antes → depois

| Antes (topo do perfil) | Depois |
| --- | --- |
| Selos em destaque (Hall da Fama em rosa), cartão grande "Nível 2 · Saideiro · 180/600 XP" com barra, 4 números com credibilidade em lima | Foto, nome, @, Fundador, bio e **3 números de mesmo peso** (rolês, seguidores, seguindo) |
| Abas: Publicações · Rolês · Avaliações | **Lugares** (padrão) · Publicações · Avaliações |
| — | **Meu mapa** (só no próprio perfil): os lugares das suas publicações, como pontos numa caixa, com "Só você vê" |
| Nível, XP, credibilidade e selos no topo | Uma linha **Reputação** no fim: "Nível 2 · Saideiro · credibilidade 41 · 2 selos ›" (abre /reputation) |

Nada foi removido: nível, XP, credibilidade, selos e Hall continuam a um toque.

## Decisões

- **Meu mapa só para a própria pessoa.** Cada post é público, mas o conjunto dos lugares de alguém revela rotina (onde mora, onde sai). Em perfil de terceiros, só a lista "Lugares".
- **Sem tiles no mapa pessoal**: pontos projetados numa caixa, sem rede, sem custo e sem enviar localização a terceiros.
- **Fonte dos lugares**: só publicações com rolê (coordenada do rolê). Check-ins não entram (são efêmeros e têm visibilidade própria).

## Testes

- `scripts/perfil.test.mjs` (4, no CI): agrupamento e projeção dos lugares; cabeçalho sem nível/XP/barra/selos e com 3 números; aba Lugares primeiro e padrão; mapa só no próprio perfil; reputação depois do conteúdo.
- Navegador (`scripts/lab/perfil.py`): meu perfil e perfil de outra pessoa, escuro e claro, antes e depois; axe sem violação séria.
- **Limite honesto:** no modo demonstração, a publicação de "Você" não tem rolê com coordenada, então o "Meu mapa" não aparece nas capturas (comportamento correto: sem lugar, sem mapa). O componente está coberto pelo teste de lógica, mas não foi visto renderizado com dados.

## Critérios de aprovação

1. O primeiro bloco do perfil é quem a pessoa é; nenhum XP ou barra de nível acima da dobra.
2. A primeira aba é "Lugares".
3. "Meu mapa" nunca aparece no perfil de outra pessoa.
4. Reputação a um toque, no fim.
