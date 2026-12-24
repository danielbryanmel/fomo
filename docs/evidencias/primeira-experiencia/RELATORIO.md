# Primeira experiência — mapa vazio, introdução e primeiro relato

Branch `fomo2/primeira-experiencia`, a partir de `fomo2/a11y-qualidade` (precisa das correções de acessibilidade em `onboarding.tsx` e na folha do mapa; ficar em cima evita conflito). PR separado. Sem banco, sem produção.

## Problema

Em produção não há relato real. Quem abre o app pela primeira vez via:
1. uma introdução que mostrava **casas reais com lotação inventada** ("Theatro Municipal · Vazio", "Central 1926 · Cheio", "Baile da Lua · Lotado") e um **perfil fictício** com "142 relatos" e "1,2 mil seguidores";
2. em seguida, um mapa apagado com uma linha cinza: "Ninguém contou como está nesta área ainda".
A promessa era desmentida em segundos, e a introdução falava de "três toques" e de reputação, coisas que não são mais o fluxo.

## O que mudou

| Onde | Antes | Depois | Por quê |
| --- | --- | --- | --- |
| Introdução | 4 passos; lugares reais com lotação; perfil fictício com XP/seguidores; "três toques" | 3 passos: **Onde tá bom agora** (exemplo marcado "EXEMPLO", sem nome real: "Uma balada · há 4 min"), **Chegou? Tô aqui → Como tá?** (o fluxo real da R2a), **No começo, o mapa é você** (a verdade sobre o app novo) | Não inventar atividade; explicar o diferencial e o que fazer |
| Mapa sem relato | Uma linha cinza | Título + **"Tô aqui"** na mesma linha (visível com a folha recolhida), uma frase que muda de dia/noite, e — só para quem nunca mandou relato neste aparelho — os 3 passos do primeiro relato | Transformar o vazio em convite, sem fingir movimento |
| Depois do primeiro relato | — | O aparelho fica marcado e os 3 passos somem | Não repetir tutorial |
| "Tô aqui" sem localização | "Precisamos da sua localização" para tudo | **Bloqueada** (como liberar, e por que lemos uma vez) × **sem sinal** (GPS, perto da porta) | Ações diferentes para causas diferentes |
| Carregando no "Tô aqui" | "Procurando o que tem por perto…" | "Achando onde você está — uma leitura da localização, só agora." | Explica o pedido de localização na hora em que ele aparece |
| "Publicar" | "Leva 3 toques." | "Vale para todo mundo na hora." | Texto desatualizado |

Textos testados contra "inventar": sem "lotado/cheio/costuma/amigos estão/N pessoas/seguidores" nos estados vazios.

## Decisão que vale discutir

O "No começo, o mapa é você" assume publicamente que o app é novo. Prefiro isso a qualquer truque: com 16 perfis, fingir movimento seria descoberto no primeiro sábado e queimaria a confiança, que é o produto.

## Testes

- `scripts/primeira-experiencia.test.mjs` (novo, 5, no CI): textos do vazio sem atividade inventada; dia × noite; passos só na primeira vez; relato marca o aparelho; introdução com 3 passos, exemplos marcados, nenhum nome dos 69 lugares reais, sem perfil fictício.
- `scripts/a11y.test.mjs` continua 8/8.
- Navegador (`scripts/lab/primeira-experiencia.py`, aparelho "novo", dois temas): introdução 4 → 3 passos, axe sem violação séria em todos os passos e no mapa vazio; "Tô aqui" com localização bloqueada mostra a mensagem certa.
- Não testado em aparelho nem com pessoas.

Evidências: `introducao-antes.jpg`, `introducao-depois.jpg`, `mapa-vazio-e-to-aqui.jpg`, `resultado-navegador.json`.
