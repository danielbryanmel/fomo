# E2 · Família de ícones e identidade de categorias — relatório de evidências (23/12/2026)

Branch `fomo2/e2-categorias`, sobre a E1. Nada de banco, migração, produção ou dado real.

## Decisão de identidade

**A forma identifica a categoria; a cor é sempre a do movimento.** O ícone nunca carrega cor de categoria. No pin ao
vivo, o disco tem a cor do nível de lotação e o ícone a tinta de texto daquele nível. Assim categoria e lotação não
disputam o mesmo canal, e daltonismo não confunde uma com a outra (a lotação já é diferenciada também por altura das
barras e por texto).

## O que muda

| Parte | O que faz |
| --- | --- |
| `src/features/categories/glyphs.ts` | Fonte ÚNICA da família (texto SVG, sem React): app, pins do mapa, capa ilustrada, vitrine e testes leem daqui |
| Família | 10 desenhos na grade 24, traço 2, pontas arredondadas: bar, boteco, pub, balada, rooftop, samba, música ao vivo, shows, restaurante, ponto. 8 vêm do protótipo aprovado na 2.1; **restaurante é novo** |
| `src/features/categories/catalog.ts` | Categorias com status `ativa` (já é tipo no banco) ou `futura` (boteco, rooftop, música ao vivo, restaurante), e o mapeamento Overture → FOMO |
| Importada × confirmada | Importada: sem ícone no mapa (ponto de base), etiqueta tracejada e sempre "segundo a base". Confirmada: ícone e nome. `music_venue` da fonte vira **"Casa com palco"** até alguém confirmar música ao vivo |
| Mapa | Pins ao vivo (30 px) e conhecidos (22 px) ganham o ícone, no tamanho do pinSpec |
| `CategoryBadge` | Etiqueta com a origem visível; vitrine em `/design-system` com a família em 16/20/24/32 px |

## Testes técnicos

- `tsc --noEmit`: ok.
- `scripts/categories.test.mjs` (no CI): 7/7 — toda categoria tem ícone; ícones só com path/circle/ellipse/rect,
  sem cor própria e dentro da grade; contraste do ícone **≥ 3:1** sobre o disco nos 4 níveis de lotação e nos 2 temas;
  ícone do pin conhecido ≥ 3:1; categoria importada nunca sem "segundo a base"; todas as categorias do piloto têm destino.
- `baseLayer`, `pinSpec` e `contrast` seguem verdes.

## Validação visual

- `familia-de-icones.png`: a família nos dois temas, em 16/20/24/32 px, no pin (4 níveis + conhecido + base) e as
  etiquetas confirmada × importada.
- **Problema achado na revisão:** o primeiro desenho de restaurante (prato duplo + vapor duplo) embolava em 16 px e
  lembrava uma câmera. Simplificado (prato único, um fio de vapor) e conferido de novo.
- `390-antes-z14.jpg` × `390-depois-escuro-z14.jpg` / `390-depois-claro-z14.jpg`: pins sem ícone → com ícone.
- `390-cartao-base-segundo-a-base.jpg`: cartão do ponto de base com a categoria tracejada.
- Desempenho com os ícones: ver `docs/evidencias/e1/RELATORIO.md`, seção "Repetição".

## Problemas que continuam (auditoria visual, não são da E2)

- Etiquetas de pin cortadas na borda direita do mapa e encostando no topo (Backyard, Espaço Unimed).
- Pins conhecidos ficam densos em Pinheiros no zoom 14: precisa de prioridade de etiqueta por nível (E1b).

## Não validado

- Aparelho físico. Teste de reconhecimento com 5 pessoas (meta: acertar a categoria em ≥ 80%): ainda não feito.
- Simulação de daltonismo: não aplicável às categorias (sem cor); a lotação já foi coberta na D0.
