# R0 — Fundação do sistema visual (24/12/2026)

Branch `fomo2/r0-fundacao`, a partir da `main` 9633f63. Sem merge, sem deploy de produção, sem migração, sem mudança de banco, RPC, RLS ou regra de negócio.

## Auditoria antes de implementar

| Item | Situação na main | O que a R0 fez |
| --- | --- | --- |
| Tokens de cor | `tokens.ts` com tema escuro/claro em variáveis CSS; camadas #151417/#1E1D22; terciário #6E6877 (3,7:1, reprova) | Paleta pura em `palette.ts`: 4 camadas aprovadas, tintas de texto para rosa/violeta, estados pressionados, foco, borda de camada; terciário e vermelho do claro corrigidos |
| Tipografia | 12 variantes com 9 tamanhos (42, 36, 28, 21, 17, 15, 13…); expandida até 17 | `scale.ts`: 7 tamanhos (44, 34, 22, 16, 15, 13, 12); expandida só de 22 para cima; nomes antigos mantidos (o app usa 437 vezes) + `small` |
| Raios | sm/md/lg/xl/pill sem papel | Raio por papel: selo 6, chip 12, controle 14, botão 16, cartão 20, folha 24 (antigos mantidos por compatibilidade) |
| Text | Reaproveitado | Tons `violet` e `onAccent`; `accent` passa a usar a tinta acessível |
| Button | Reaproveitado, pílula 54 | Raio 16, 52/44, pressionado com fundo próprio, foco, desativado, carregando com rótulo |
| IconButton | 48 (filled 40, abaixo de 44) | filled 44 com raio 14, foco, desativado |
| Chip | 34 de altura, alvo via hitSlop (não existe na web) | Parte visível 36, área de toque real 44, foco, desativado, ponto à esquerda |
| Card | raio 16, sem borda | raio 20, borda de 1 px, tom ao vivo |
| Riscos de regressão | Tamanhos e raios mudam no app todo; telas com estilo próprio não mudam | Conferido em 5 telas × 2 temas × 2 larguras (capturas abaixo) |

## Componentes

- Criados: `src/theme/palette.ts`, `src/theme/scale.ts`, catálogo `/design-system` refeito.
- Modificados: `Text`, `Button`, `IconButton`, `Chip`, `Card`, `PressableScale` (aceita `dataSet`), `tokens.ts`, `mode.ts` (anel de foco só de teclado).
- O catálogo aparece em desenvolvimento e no Preview (fomo-dev); em produção redireciona para o mapa.

## Testes

| Verificação | Resultado |
| --- | --- |
| `npx tsc --noEmit` | ok |
| `scripts/design-tokens.test.mjs` (contraste nos 2 temas, 7 tamanhos, expandida ≥ 22, raios, alvos) | 21/21 |
| `scripts/ui-components.test.mjs` (sem hex/rgba, sem fontSize/raio/altura literal, papel, estado, foco) | 22/22 |
| axe no catálogo, 390 e 1280, escuro e claro | 0 sério/crítico (resta `meta-viewport`, moderado, do app todo) |
| axe, problemas sérios em 5 telas × 2 temas a 390 | 140 → 85 (lugar 12 → 0, quero ir 21 → 8) |
| Alvos < 44 no catálogo | só o voltar do cabeçalho (ScreenHeader, fora da R0) e o botão de ícone mostrado já encolhido no estado pressionado |
| Foco de teclado (Tab) | anel sólido de 3 px na cor `focus` |
| Movimento reduzido | toque sem escala, só opacidade 0,8; normal escala 0,96–0,97 |

## Limitações

- Testes de componentes são estáticos (código) + verificação no navegador; o projeto não tem executor de testes de React.
- Telas não migradas ainda têm tamanhos e cores próprios (ScreenHeader, TextTabs, OptionGrid, DemoTag, telas grandes). Ficam para R1/R2 e para cada tela redesenhada.
- No desktop, telas fora do mapa continuam na coluna de celular (R9).
- Nenhum teste em celular físico nesta entrega.
- Mapa capturado sem as tiles (bloqueadas no ambiente de captura).
