# Revisão para os primeiros usuários (24/12/2026)

Olhar de quem nunca ouviu falar do FOMO. Base: telas do build de laboratório (R1.1/R3, 390 e 320 px, claro e escuro), auditorias visuais de 20–24/12 e **números reais de produção** (16 perfis, 69 lugares, 1 check-in real; nenhum relato real recente). Não houve teste com pessoas nem em aparelho.

## O que faria alguém desistir nos primeiros 5 minutos

1. **Abrir numa sexta 22 h e o mapa estar apagado.** Em produção não há relato real: o topo diz "Sem relato agora", o carrossel some, os 69 pins são anéis cinzas. A proposta ("veja onde tá bom agora") não se cumpre na primeira abertura — e o modo demonstração esconde isso de nós.
2. **A introdução promete o que o mapa não mostra.** A abertura exibe "Lotado / Cheio / Tranquilo" com casas reais; em seguida o mapa real está vazio. Promessa e realidade se chocam em 10 segundos.
3. **Não entender o que fazer.** Sem relato por perto, a única ação é "Tô aqui", que só faz sentido para quem já está num lugar da lista de 69.
4. **Lugar errado ou fechado.** 25 dos 69 pontos são aproximados (só a rua) e a curadoria é de 25–28/11.
5. **Feed e perfil vazios** para quem não segue ninguém (o modo demonstração mostra "Ontem à noite · top 3" e "Seu 2026 no rolê", que dependem de dados que não existem em produção).

## Lista priorizada

### A. Bloqueadores para convidar 5–10 amigos
| # | Item | Por quê | Tamanho |
| --- | --- | --- | --- |
| A1 | **Noite combinada**: convidar os 5–10 amigos para a mesma noite e região, com 3–4 lugares-alvo | Resolve o mapa vazio com gente real, sem fingir atividade. É produto, não código | 0 código |
| A2 | **Estado vazio honesto e útil no mapa** quando não há relato na cidade inteira: "Ninguém contou ainda hoje. Os lugares mais movimentados nas últimas sextas foram…" **só quando houver histórico real**; sem histórico, convite direto para ser o primeiro + atalho "Tô aqui" | Hoje o vazio é mudo | P |
| A3 | **Introdução coerente**: trocar o carrossel de estados fictícios por uma explicação com exemplo marcado como exemplo | Promessa × realidade | P |
| A4 | Publicar R0 → R1 → R2a → R1.1 (e R3) depois da validação no Preview e no celular dele | As correções de toque duplo nos Termos (R2a) e de contraste (R1.1) são bugs reais | — |
| A5 | Revisar os 25 pontos aproximados e os 11 sem fonte | Primeiro "cheguei e não era aqui" mata a confiança | M (curadoria) |

### B. Importantes antes do lançamento público
- Base importada (Overture) no mapa como camada "segundo a base", com promoção por uso (ver `base-de-lugares.md`).
- Feed sem dados: esconder blocos que dependem de volume ("top 3 de ontem", retrospectiva) até existirem dados.
- Ficha R3 completa: linha da noite redesenhada, "confirmado pela galera", amigos que já foram (RPC nova, com autorização).
- Folha do mapa: os 2 avisos do axe vindos do `role="slider"` da biblioteca.
- Medir a abertura do mapa em celular real (a R1.1 pode ter ficado 0,5–0,9 s mais lenta com CPU 4×).
- R2b: vibe e fila opcionais no relato (migração própria, com autorização).
- 320 px: no mapa, as etiquetas dos pins ficam muito cortadas ("E. Lotado") e os botões de zoom encostam nelas.

### C. Pode esperar
- Pins conhecidos na GPU (só acima de ~300 por tela).
- Restaurantes.
- Horário de funcionamento (não há fonte confiável e licenciável).
- Funções sociais novas (grupos, conversas) — o produto precisa de uso antes de mais social.

## Consistência, acessibilidade e telas pequenas (o que foi medido)
- Mapa (R1.1) e ficha (R3) sem violação séria do axe nas telas testadas, exceto a folha da biblioteca.
- Contraste do "Cheio" no tema escuro corrigido (4,1 → 5,5:1).
- Barra de abas agora é `tablist` e usa a escala do R0.
- Ficha sem rolagem horizontal em 320 px; "Tô aqui" sempre visível.
- Carregamento: mapa e ficha têm esqueleto; o erro de rede do mapa tem "Tentar de novo" (força nova leitura).
