# E1 · Mapa em camadas para milhares de lugares — relatório de evidências (23/12/2026)

Branch `fomo2/e1-mapa-camadas`, sobre a D0 (`fomo2/d0-base-visual`) com a `main` atual (1.1 publicada).
Nada de banco, migração, produção ou dado real. Os lugares dos testes são **sintéticos** (o piloto real ainda não chegou
ao fomo-dev: o domínio do Overture continua recusado nesta sessão).

## O que muda

| Antes | Depois |
| --- | --- |
| Cada lugar sem relato era um elemento HTML sobre o mapa | Lugares importados viram **uma camada desenhada pela GPU** (fonte GeoJSON do MapLibre, com agrupamento) |
| Sem regra para milhares de pontos | Nível `base` do pinSpec: ponto de 7 px, nome só no zoom ≥ 16, agrupa até o zoom 15 |
| — | **Ao vivo e conhecidos continuam pins próprios, por cima de tudo, e nunca agrupam.** Ponto de base a menos de 35 m de um pin ao vivo/conhecido sai da fonte agrupável: nenhum grupo se forma em cima de um lugar com relato e o mesmo lugar nunca aparece duas vezes |
| — | Toque no grupo aproxima até ele se abrir; toque no ponto abre o cartão "segundo a base · ainda não confirmado pela galera", com Como chegar e a fonte (Overture, CDLA-Permissive-2.0) |
| — | Laboratório só em Preview/local (`EXPO_PUBLIC_LAB=1`, ligado pelo `build-web.mjs` apenas fora de produção): `?densidade=1000…9000` e `&render=dom` para comparar com o jeito antigo |

## Testes técnicos (automatizados)

- `tsc --noEmit`: ok.
- `scripts/baseLayer.test.mjs` (no CI): 7/7 — tamanho e zoom iguais ao pinSpec; ao vivo nunca agrupável em nenhuma
  combinação; ponto colado a lugar ao vivo sai da fonte; vizinhos de célula; 9.000 × 300 em < 150 ms com resultado
  igual à força bruta; gerador determinístico; GeoJSON só com id, nome e categoria.
- `pinSpec.test.mjs` 7/7 e `contrast.test.mjs` 10/10 seguem verdes.
- Build sem a flag de laboratório: o caminho do laboratório fica desligado (a flag é `false`).

## Medição de desempenho (build local com dados de demonstração)

Como foi medido: Chrome headless, celular intermediário simulado (390×844, DPR 2, **CPU 4× mais lenta**; e 6× para
aparelho fraco) e desktop (CPU 1×). Arrastar = 3 s de pan contínuo no zoom 13 sobre Pinheiros; zoom = animação de 11
para 15,5. Script: `scripts/lab/mapa-desempenho.py`. Dados brutos: `medicao-*.json`.

**Limite importante:** aqui o desenho é por software (sem GPU) e os tiles de rua do OpenFreeMap são bloqueados (cenário
sem ruas). Os números absolutos são pessimistas para a camada GPU e otimistas por faltar as ruas. **A comparação entre os
modos é o que vale.** Com 0 lugares, o próprio app já roda a ~16 fps nesse ambiente: é o piso da medição, não do app.

### GPU (novo) × HTML (antigo), CPU 4×

| Lugares | Modo | Pronto (ms) | Elementos na página | Arrastar (fps) | Pior quadro (ms) | Zoom (fps) |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 0 | — | 2.009 | 551 | 16,8 | 83 | 32,5 |
| 1.000 | GPU | 1.961 | 553 | 16,5 | 83 | 33,9 |
| 1.000 | HTML | 2.232 | 2.549 | 7,8 | 183 | 10,3 |
| 3.000 | GPU | 2.392 | 553 | 15,8 | 117 | 31,2 |
| 3.000 | HTML | 2.392 | 6.539 | 3,8 | 367 | 4,8 |
| 5.000 | GPU | 2.402 | 553 | 16,0 | 133 | 29,5 |
| 5.000 | HTML | 2.993 | 10.525 | 2,1 | 617 | 2,7 |
| 9.000 | GPU | 2.629 | 553 | 17,7 | 83 | 30,8 |
| 9.000 | HTML | 3.797 | 18.497 | **1,0** | **1.333** | 1,4 |

### Aparelho fraco (CPU 6×) e desktop (CPU 1×), 9.000 lugares

| Cenário | Modo | Arrastar (fps) | Pior quadro (ms) | Zoom (fps) |
| --- | --- | ---: | ---: | ---: |
| CPU 6× | GPU | 10,1 | 283 | 19,7 |
| CPU 6× | HTML | 0,8 | 1.500 | 0,9 |
| CPU 1× | GPU | **57,9–59,2** | 33–50 | 60 |
| CPU 1× | HTML | 2,2 | 1.047 | 4,4 |

### Repetição (3 rodadas, CPU 4×, com os ícones da E2)

| Lugares | Arrastar (fps) | Zoom (fps) | Pronto (ms) |
| ---: | --- | --- | --- |
| 0 | 14,4 · 16,9 · 15,9 (mediana 15,9) | 27,3 · 31,1 · 30,0 | 1.725–2.218 |
| 9.000 | 12,9 · 14,7 · 12,9 (mediana 12,9) | 22,1 · 27,6 · 22,0 | 2.650–2.759 |

Leitura honesta: com 9.000 pontos a camada GPU custa ~3 fps no arrastar e ~8 fps no zoom no celular simulado, e
~0,8 s a mais até ficar pronta. O jeito antigo cai para 1 quadro por segundo. **A meta do plano (≥ 50 fps em
Android intermediário) não pode ser confirmada aqui**: exige aparelho físico com GPU.

## Validação visual (capturas)

- `grade-9000-gpu-x-html.jpg`: 9.000 lugares, zoom 12/14/16, GPU (em cima) × HTML (embaixo). O HTML vira uma mancha;
  a GPU mostra grupos discretos e, de perto, pontos.
- `390-9000-gpu-z12/z14/z16.jpg`, `1280-9000-gpu-z14.jpg`, `390-cartao-base.jpg` (cartão do ponto de base).
- Os números dentro dos grupos não aparecem nas capturas: as fontes do mapa vêm do mesmo servidor bloqueado. No
  Preview, com rede, eles aparecem.

## Problemas encontrados e corrigidos durante a E1

- Toque no ponto de base abria e fechava o cartão na mesma hora (o clique geral do mapa limpava a seleção): corrigido.
- Grupos grandes demais competiam com os pins ao vivo: raio e opacidade reduzidos.

## Não validado

- **Aparelho físico**: não tenho um. Teste no Preview pelo seu celular: `?densidade=9000` e `?densidade=9000&render=dom`.
- **Dados reais do piloto**: a camada está pronta, mas o arquivo da base (`/lugares/base.json`) ainda não existe.
- Tema claro do mapa com milhares de pontos: capturado só no build de demonstração.
