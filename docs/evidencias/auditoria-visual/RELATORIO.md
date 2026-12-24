# Auditoria visual do app inteiro (24/12)

Base: 25 telas × 390 px (escuro e claro) e 1280 px (escuro), build de laboratório com dados de demonstração (`scripts/lab/varredura.py`). Folhas de contato: `telas-390-escuro.jpg`, `telas-390-claro.jpg`, `telas-1280.jpg`.

## Diagnóstico

O app tem **duas identidades**. O caminho mapa → cartão → ficha → Tô aqui → Como tá? (R0–R3, R2a) já é um produto: hierarquia clara, uma ação rosa por tela, idade sempre visível, nada inventado. O resto (feed, perfil, Hall, retrospectiva, convite) ainda é a fase anterior: XP, níveis ("Saideiro", "Lenda da Madrugada"), "1,2 mil seguidores", ranking, banners rosa. Em produção, com 0 relatos, esse segundo app aparece **vazio ou com zeros**, e é ele que a pessoa vê ao tocar em Feed e Perfil.

| Tema | O que vi | Impacto | Gravidade |
| --- | --- | --- | --- |
| Hierarquia | Feed abre com banner rosa da retrospectiva + "Ontem à noite · top 3" + sugestões com dois "Seguir" rosa: três blocos competindo antes de qualquer coisa "agora" | Quem abre o Feed não sabe o que fazer | alta |
| Rosa | Rosa usado em ação principal, mas também em "Seguir", selos do Hall, banner e chip "Hall da Fama 2026" | O rosa deixa de significar "faça isto" | média |
| Densidade | Perfil: 4 números + nível + XP + selos + primeiros passos + 2 botões antes do conteúdo | Pesado para quem tem 0 de tudo | alta |
| Consistência | Ficha antiga com "Tô aqui" no meio da rolagem × Rolê (evento) com barra fixa "Tô aqui · informar" × R3 com barra fixa | Mesmo gesto em lugares diferentes | média (resolvido pela R3) |
| Uma mão | Ações principais embaixo no mapa, ficha, rolê e relato; no Feed/Perfil as ações ficam no topo | ok onde importa | baixa |
| Estados vazios | Mapa vazio agora convida (#20); Feed/Perfil vazios mostram zeros e blocos de ranking | Parece abandonado | alta |
| Carregamento/erro | Esqueletos no mapa e na ficha; erros do relato bem tratados (R2a) | ok | — |
| Transições | Pin → cartão: o cartão sobe da base (R1.1); cartão → ficha: troca de tela padrão. Faltava um elo visual | Sem continuidade | média |
| 1280 px | Coluna de celular com texto "feito para o celular" ao lado | Aceitável enquanto o público é celular | baixa agora |
| Tema claro | Ícones do cabeçalho do Feed usavam o fundo escuro fixo de "sobre foto": ícone escuro sobre cinza-escuro | Ícones quase invisíveis | média |

## O que mudei nesta branch (`fomo2/visual-ajustes`) e por quê

| Mudança | Justificativa pela experiência |
| --- | --- |
| Cartão do lugar ganha o **mesmo ícone de categoria** do pin e da ficha (R3), na cor da lotação quando ao vivo; nome em até 2 linhas | Elo visual pin → cartão → ficha sem animação decorativa: a forma que a pessoa tocou no mapa reaparece no cartão e no topo da ficha |
| Ícone do "Contar como está" no cartão na cor do texto sobre rosa | O ícone branco sobre rosa destoava do rótulo preto |
| "Seguir" das sugestões passa a botão secundário | Rosa volta a significar a ação principal da tela |
| Ícones do cabeçalho do Feed (pessoas, mensagens, notificações) em vidro do tema | Corrige o contraste no tema claro; "preenchido" fica só para cima de foto/mapa |
| Teste: `IconButton` "filled" nunca com ícone na cor do tema | Impede a volta do problema |

Antes/depois: `feed-e-cartao-antes-depois.jpg` (Feed no claro; cartão no escuro e claro). axe: 0 violações sérias antes e depois nas duas telas.

## Transição mapa → cartão → ficha

Não usei Claude Motion nem fiz estudo de animação nesta sprint. O que falta na transição é **reconhecimento** (é o mesmo lugar?), não movimento. O ícone de categoria repetido nas três etapas resolve isso sem custo de desempenho nem risco com "reduzir movimento". Um "elemento compartilhado" animado (o ícone voando do cartão para a ficha) só vale depois que o app estiver em uso real e alguém reclamar de desorientação.

## O que eu NÃO mudei, e proponho como próximas entregas

1. **Feed "Agora"** (R5): no topo, o que está acontecendo perto e o que quem você segue contou hoje; retrospectiva, Hall e top 3 recolhidos no fim e escondidos quando não há dado real. Maior ganho de produto fora do mapa.
2. **Perfil sem placar** (R6): identidade, "meus lugares", contribuições reais; nível/XP/credibilidade recolhidos. Com 0 relatos, um perfil de números é um perfil de zeros.
3. Padronizar a barra fixa "Tô aqui" do Rolê (evento) com a da ficha R3.
4. Desktop com painel lateral só depois de existir uso real no desktop.

Esses dois primeiros mudam o que a pessoa vê, por isso não foram feitos sem a sua decisão.
