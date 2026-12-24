# R1 — Mapa premium (24/12/2026)

Branch `fomo2/r1-mapa-premium`, sobre a R0 (`fomo2/r0-fundacao`, 35ddb7b). PR em rascunho #14 com base na R0.
Sem merge, sem deploy de produção, sem migração, sem mudança de banco, RPC, RLS ou regra de negócio.

## Estratégia de branches

A R0 não foi mesclada, e a camada de base (E1) e as categorias (E2) estão sobre a D0, que reescreve os mesmos
tokens. Mesclar a cadeia inteira traria a ficha do lugar (R2) e uma segunda paleta. A R1 parte da R0 e copia da E2
(f9ab93b) só os arquivos do mapa (commit 7ddec0a). A branch da R0 não foi alterada.

## Exploração (Claude Design)

Página "R1 · Mapa (24/12)" do canvas FOMO Noite Viva — protótipos: A comando no topo, B Agora × Explorar,
C comando na base, e a comparação. Escolhida: C.

## O que mudou

- Topo: marca e "N ao vivo · hora" (toque abre a lista). Sem busca nem filtros no topo.
- Folha: busca com região, filtros (Agora, Tudo, categorias, Rolês, Filtros), carrossel "Acontecendo agora"
  (só relato válido, ordenado pela lotação, idade visível) e a lista.
- Lugar tocado: o cartão ocupa o lugar da folha (Contar como está, Ver lugar, Como chegar).
- Mapa: etiqueta perto da borda direita troca de lado ou encolhe; zoom do desktop embaixo; tokens da R0.

## Problemas encontrados e corrigidos

| Problema | Correção |
| --- | --- |
| E1/E2 sobre a D0 conflitavam com os tokens da R0 | Cópia só dos arquivos do mapa; cores dos marcadores na paleta da R0, com teste |
| Etiquetas cortadas na borda direita (2 no mapa inicial) | Troca de lado ou reticências; medida por layout (a animação de entrada distorcia a medida) e `box-sizing` |
| Zoom do desktop cobria etiquetas do topo | Embaixo, acima da localização |
| Alça da folha aparecia atrás do cartão do lugar | Cartão com a altura da folha recolhida |
| "Contar como está" quebrava em duas linhas | Ação principal inteira; Ver lugar e Como chegar abaixo |
| Botão de localização sobre a busca aberta | Some com a folha inteira aberta |
| Aviso de localização no meio dos resultados | Some durante a busca |
| Carrossel começava por "Vazio" (ordem da consulta) | Ordenado pela lotação |
| 11 alvos de toque abaixo de 44 px no mapa | 0 |

## Testes

| Verificação | Resultado |
| --- | --- |
| TypeScript, CI (3 jobs) | verdes |
| Tokens, pins, base, categorias, frescor | 49/49 |
| Componentes R0, regras da tela do mapa (R1), colunas de perfil | 35/35 |
| axe, problemas sérios no mapa a 390 (escuro / claro) | 13 / 15 → 8 / 8; contraste 3 / 5 → 0 |
| Alvos < 44 px fora dos pins | 11 → 0 |
| Etiquetas cortadas na borda (inicial e 9.000 lugares em z12, z14, z16) | 2 → 0 |

Restam no axe, todos de antes da R1: a folha da biblioteca exposta como "slider" sem valor e a barra de abas.

## Desempenho (CPU 4× e 1×, 9.000 lugares sintéticos, mesma máquina, rodadas alternadas)

| Build | CPU | Pronto (ms) | Arrastar (fps) | Zoom (fps) |
| --- | --- | ---: | ---: | ---: |
| E2 (base) | 4× | 5.604–5.717 | 3,2–3,3 | 5,4–6,3 |
| R1 | 4× | 5.681–5.690 | 3,2–3,4 | 3,1–4,3 |
| E2 (base) | 1× | 2.131–2.179 | 22,1–25,5 | 45,4–55,6 |
| R1 | 1× | 2.218–2.234 | 23,7–25,4 | 50,2–52,8 |

Desenho por software e tiles bloqueados: números absolutos pessimistas; a comparação é o que vale. Arrastar igual;
zoom a 4× 1–2 fps abaixo, dentro da variação entre rodadas.

## Limitações

- O Preview foi construído (Vercel: sucesso; o job de CI que repete o build confere que o pacote só fala com o fomo-dev),
  mas não consegui abrir o endereço publicado daqui. Validação visual do Preview e no iPhone: pendentes.
- Estado de erro não foi provocado (o modo de demonstração não falha); o caminho de erro da tela não mudou.
- Desktop continua na coluna de celular (R9).
- "Amigos lá" do protótipo não entrou: o mapa não tem esse dado sem uma consulta nova.
- Números dos grupos da base não aparecem nas capturas locais (a fonte do mapa vem do servidor de tiles bloqueado).
