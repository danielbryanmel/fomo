# D0 · Base visual Letreiro 2 — relatório de evidências (23/12/2026)

Branch `fomo2/d0-base-visual`, sobre `fomo2/2.1-forma` (5329974, outra sessão, 20/12), que está sobre a 1.1.
Nada de banco, migração ou produção.

## O que entra

| Parte | Origem | O que faz |
| --- | --- | --- |
| Tokens AA, tintas de texto, escala tipográfica, 8 glifos, capa ilustrada | 2.1 (5329974) | Reaproveitado sem mudança |
| `src/theme/palette.ts` | D0a | Paleta sem `react-native`, para o teste de contraste importar; `tokens.ts` reexporta |
| `surfaceSheet`, `pin.base`, `pin.known`, `pin.knownFill` | D0a | Folha sobre o mapa e os 3 níveis de lugar, nos dois temas |
| Tranquilo com texto `#FFFFFF` | D0a | Era 4,47:1 (reprovava); agora 5,00:1 |
| Lotado no tema claro com ponto `#6E8C00` | D0a | Era 1,82:1 contra o fundo; agora 3,46:1 |
| `scripts/contrast.test.mjs` + `contrast-lib.mjs` (no CI) | D0a | 10 testes: texto ≥ 4,5:1 em 4 superfícies, etiquetas de lotação, marcadores ≥ 3:1, base × conhecido |
| `src/features/map/pinSpec.ts` + `scripts/pinSpec.test.mjs` (no CI) | D0b | Regra única dos 3 níveis: ao vivo nunca agrupa; base discreta e sem nome até o zoom 16; pulso só no Lotado fresco e nunca com "reduzir movimento" |
| `src/components/map/VenuePin.tsx` + vitrine em `/design-system` | D0b | Referência visual dos 6 estados, com rótulo para leitor de tela |
| `ProgressBar` com rótulo padrão | D0 | Corrige `aria-progressbar-name` em todas as barras sem rótulo |

O mapa ainda não usa `pinSpec`: isso é a X1a, com os dados do piloto.

## Testes

- `tsc --noEmit`: ok.
- `contrast.test.mjs`: 10/10. `pinSpec.test.mjs`: 7/7.
- Vitrine em `/design-system` (build de desenvolvimento) a 390, 1280 e 390 com "reduzir movimento": sem erro de página; os 6 rótulos acessíveis corretos; única violação séria restante era `aria-progressbar-name`, corrigida em seguida.

## Acessibilidade (axe, violações sérias e críticas, build de demonstração)

Antes = branch 1.1 (e8df034). Depois = esta branch, **antes** da correção do `ProgressBar` (a correção tira mais 2 no perfil; conferir no Preview).

| Tela | Contraste antes → depois | Total sério antes → depois |
| --- | ---: | ---: |
| Mapa 390 | 3 → 0 | 18 → 15 |
| Lugar 390 | 5 → 0 | 5 → 0 |
| Feed 390 | 9 → 2 | 30 → 23 |
| Perfil 390 | 8 → 3 | 19 → 14 |
| Tô aqui 390 | 0 → 0 | 0 → 0 |
| Lugar 1280 | 6 → 0 | 6 → 0 |
| Feed 1280 | 10 → 2 | 31 → 23 |
| Perfil 1280 | 9 → 3 | 20 → 14 |

Restam no feed e no perfil 5 problemas de contraste e violações antigas de ARIA (`aria-required-parent`, `label-content-name-mismatch`, `image-alt`), que existem desde antes da 2.0. Ficam para V1/V2, que reescrevem essas telas.

## Capturas

`{390,1280}-{mapa,lugar,feed,perfil,aqui}-{antes,depois}.jpg` e `vitrine-{390,1280,390-reduzido}.jpg` nesta pasta.
O fundo do mapa sai preto porque os tiles do OpenFreeMap são bloqueados no ambiente de captura.

## Não medido aqui

- Aparelho físico intermediário: não tenho um. Pedir teste no celular pelo Preview.
- Desempenho do mapa: a D0 não muda o código do mapa; a medição com densidade real é critério da X1.
