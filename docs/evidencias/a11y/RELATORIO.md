# Acessibilidade e qualidade — consolidação (24/12)

Branch `fomo2/a11y-qualidade`, a partir da R1.1 (`fomo2/r1-1-mapa-refino`). Sem banco, sem produção.
Ferramenta: `scripts/lab/varredura.py` — 25 telas × tema escuro e claro em 390 px + tema escuro em 1280 px; axe 4 (WCAG 2.0/2.1 A/AA + boas práticas), só impacto **sério/crítico**; alvos menores que 44 px; rolagem lateral.

## Resultado

| | Antes | Depois |
| --- | --- | --- |
| axe sérios/críticos, 390 px (50 telas) | **100** em 7 regras | **0** |
| axe sérios/críticos, 1280 px (25 telas) | **49** | **0** |
| Alvos < 44 px, 390 px | 116 (42 telas) | 50 (20 telas) |
| Rolagem lateral | nenhuma | nenhuma |

"Antes" = build da integração R2a+R1.1+R3; "depois" = esta branch (R1.1 + correções). A ficha (R3) não está nesta branch; ela já não tinha violação séria.

## O que causava cada problema e como foi corrigido (causa, não aviso escondido)

| Regra axe | Causa real | Correção |
| --- | --- | --- |
| aria-required-attr + nested-interactive **na folha do mapa** (os 2 problemas da R1.1) | O @gorhom/bottom-sheet põe `accessibilityRole="adjustable"` no container, na alça e no fundo. Na web isso vira três `role="slider"` sem valor; o container ainda é focável e contém botões | Container sem papel (`accessible={false}`, `accessibilityRole={null}`); **alça própria = botão** "Abrir/Recolher lista de lugares" com `aria-expanded`, 44 px, Enter/Espaço/toque; fundo decorativo. Testado: Enter abre, Espaço fecha, toque abre, 0 sliders |
| aria-required-attr em switch e radio (Ajustes, Sugerir rolê) | RN-web não traduz `accessibilityState.checked` para `aria-checked` nesses papéis | `aria-checked` explícito em `ToggleRow` e `OptionGrid` |
| aria-prohibited-attr (avaliação em estrelas, passo do onboarding) | `aria-label` num `div` sem papel | `role="img"` com o rótulo |
| image-alt (feed, perfil, memórias, retrospectiva, 13 lugares) | `expo-image` sem `accessibilityLabel` | Texto alternativo vazio nas imagens decorativas (o controle em volta já tem nome); fotos de conteúdo mantêm descrição |
| aria-progressbar-name (perfil, convite, primeiros passos) | `ProgressBar` com nome opcional | Nome **obrigatório** no tipo; todos os usos nomeados |
| color-contrast (feed, perfil, grupo, memórias, hall, retrospectiva) | `colors.accent` (magenta da marca, 4,1–4,4:1) usado como **cor de texto**; texto preto a 85% sobre magenta; contador de fotos preto sobre cinza no tema claro (2,3:1); porcentagem da enquete em `muted` | Texto rosa passa a usar o token `magentaInk` que já existia e é testado; sem opacidade no texto sobre magenta; contador sempre claro sobre selo escuro; porcentagem em `secondary` |
| nested-interactive (notificações) | A linha inteira era um botão com link de perfil dentro | Linha = foto (link do perfil) + texto (botão que abre a notificação); "não lida" vira texto para leitor de tela |
| scrollable-region-focusable (Termos) | Área de rolagem só com texto não recebia foco | `tabIndex=0`, rótulo e anel de foco |

Alvos de toque corrigidos na origem: **botão voltar do cabeçalho** (38 → 44 px, aparece em 32 telas; o fundo era branco 6% e sumia no tema claro), abas de texto (41 → 44), "Primeiros passos" (linhas 34 → 44, fechar 18 → 44), dispensar sugestão (24 → 44), compartilhar o top 3 (17 → 44). Causa comum: `hitSlop` — **na web ele não existe**.

## O que ficou (com motivo)

- Alvos < 44 restantes: links dentro de texto (permitidos pela WCAG 2.5.8), campos de formulário cujo `input` mede 41 dentro de uma caixa clicável de 54, "Ver todas"/"Selecionar" (texto clicável de 18–21 px de altura) e o interruptor de "Avisar de rolê perto de mim". Próxima rodada.
- Ordem de tabulação do mapa: a alça vem **depois** da lista (o gorhom a desenha depois do conteúdo). Funciona, mas quem usa teclado passa por ~30 lugares antes dela.
- O botão "Map" e a atribuição do MapLibre recebem foco (biblioteca).

## Testes

- `scripts/a11y.test.mjs` (novo, no CI, 8 testes): toda `<Image>` com alt; toda `ProgressBar` com nome; `switch`/`radio` com `aria-checked`; texto rosa sem `accent`; folha sem slider e alça-botão de 44 px; voltar com 44 px; notificação sem controle aninhado; `role="img"` nos rótulos corrigidos.
- `r1-1-mapa.test.mjs`: limite da folha recolhida sem relato ajustado de 210 para 230 px (+20 da alça de 44 px; antes ela tinha 24 px e não era clicável por teclado).
- Navegador: varredura completa antes/depois (`resumo.json`, `varredura-depois-390.json`), alça por teclado nos dois temas.
- Não testado com leitor de tela real (VoiceOver/TalkBack) nem em aparelho.
