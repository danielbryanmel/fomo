# Mapa — desempenho (24/12/2026)

Ambiente: Chrome headless, 390×844, CPU 4× mais lenta, WebGL **por software** (SwiftShader, sem GPU), tiles do mapa
bloqueados pela rede da sessão (fundo vazio). Os números absolutos são pessimistas; a comparação entre versões é o que vale.
Scripts: `scripts/lab/mapa-arrasto.py` (arraste real) e `scripts/lab/mapa-desempenho.py` (método antigo).

## O que está comprovado

| Achado | Evidência |
| --- | --- |
| O "9 fps no arraste" era em boa parte da medição | O método antigo (`panBy` sem animação a cada quadro) dispara `moveend` em **todo** quadro, e com ele a atualização de região do app. Arraste real de ponteiro (`moveend` só ao soltar): **19 fps** (densidade 2x, CPU 4x) e 40 fps (CPU 1x). |
| O gargalo é o preenchimento de pixels do WebGL | Mesmo arraste: densidade 1x 32 fps · 2x 18 · 3x 10. Canvas oculto: 47 fps. |
| DOM, vidro, sombras e animações não são o gargalo | A/B no mesmo build, 2 rodadas cada: sem `backdrop-filter` 18–19 fps · sem marcadores HTML 20 · sem sombras 18 · sem animações 20–21 (base 19). |
| JavaScript pesa pouco no arraste real | Perfil de CPU: ~12% em JS (MapLibre ~9%, app ~2%) · 84% nativo (desenho). |
| Etiquetas não se sobrepõem | Zoom 12,5 / 14 / 15 / 16: 0 pares sobrepostos (o declutter atual funciona). Há nomes cortados com "…" (2 no zoom 12,5), por desenho. |
| Volume de lugares não pesa | 0 / 1.500 / 3.000 / 9.000 lugares (camada de base na GPU): elementos ~800 e fps iguais em todos. |

## Otimização entregue (comprovada)

**Canvas do mapa no máximo em 2x** (`mapPixelRatio`). Em tela 3x (iPhone Pro/Max, muitos Android):

| | antes | depois |
| --- | ---: | ---: |
| Arraste, tela 3x (CPU 4x) | 11,0 / 10,9 fps | **19,5 / 19,6 fps** |
| Arraste, tela 2x (CPU 4x) | 19,4 / 20,0 | 19,8 / 19,1 (sem mudança, esperado) |

Custo visual: só o fundo (ruas, quadras, nomes de rua) fica em 2x numa tela 3x. Pins, nomes, etiquetas e a folha do FOMO são HTML e continuam na nitidez total. **Não comparado com tiles reais** (bloqueados aqui): conferir num aparelho 3x antes de publicar.

## Carregamento (medido, sem mudança nesta entrega)

CPU 4x: HTML pronto em ~0,5 s, canvas do mapa em ~1,7–1,9 s, primeiro pin em ~2,5 s. JavaScript: 4,1 MB sem compressão em 6 arquivos (app 1,1 MB, MapLibre ~1,3 MB, comum 1,8 MB). As fontes (6 × 40 KB) não bloqueiam.

## Hipóteses (não comprovadas; propostas)

1. **Carregar o MapLibre em paralelo com o app** (preload do chunk do mapa): pode antecipar o canvas em algumas centenas de ms. Medir com o mesmo `carga.py`.
2. **Busca da região só depois de parar** (debounce ~250 ms + cache por área): hoje não pesa no arraste real (um `moveend` por gesto), mas `flyTo` encadeados e o método antigo mostram que cada `moveend` custa.
3. **Marcadores HTML → camada de símbolos para os curados sem ao vivo**: tira ~350 elementos do DOM. O A/B mostrou ganho pequeno (19 → 20 fps), então só vale junto com outra mudança visual dos pins.
4. **Base em 1 arquivo de ~360 KB comprimido** (8.960 lugares): medição de carga com a base real no PR da base estática; em aparelho fraco, considerar carregar por região.
