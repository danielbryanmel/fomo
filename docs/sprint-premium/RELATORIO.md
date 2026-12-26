# Sprint "Experiência premium" (24/12, tarde) — relatório

Sem merge, sem deploy de produção, sem migração aplicada, sem dado alterado. Produção só leitura.

## Entregas (todas em rascunho, CI 7/7 verde e build da Vercel com sucesso)

| PR | Branch (base) | O quê | Evidência |
| --- | --- | --- | --- |
| #24 | `fomo2/r5-feed-agora` (#22) | Feed "Agora": amigos na rua, mais movimentado (só fresco Cheio/Lotado), como está; ranking e retrospectiva no fim | `docs/evidencias/r5-feed/` |
| #25 | `fomo2/r6-perfil` (#22) | Perfil: identidade e Lugares primeiro; Meu mapa só para si; reputação numa linha no fim | `docs/evidencias/r6-perfil/` |
| #26 | `fomo2/r4-salvar-lugar` (#22) | Salvar lugar: **migração preparada, não aplicada** + app que esconde o botão sem ela | `docs/evidencias/r4-salvar/` |
| #27 | `fomo2/ds-auditoria` (#22) | Auditoria do design system + catraca no CI (valores soltos só diminuem) | `docs/evidencias/design-system/` |
| #23 | `fomo2/integracao-r` | Árvore de verificação com tudo junto (não mesclar) | `docs/integracao/AUDITORIA.md` |

Estratégia de branches: as quatro novas são **irmãs** sobre #22 (não empilhadas entre si), porque Feed, Perfil e cartão do mapa já foram tocados por A11y/Visual.

## Testes na árvore integrada

| Nível | Resultado |
| --- | --- |
| Automatizado | 21 arquivos de teste de script, todos passando; banco 525/525; `tsc` ok |
| Navegador (build local, dados de demonstração) | 100 telas, 0 violações sérias do axe; presença em 6 toques; salvar/tirar lugar; Feed e Perfil antes/depois nos dois temas |
| Preview | build da Vercel ok em todos; **não aberto por mim** |
| Aparelho físico / usuários reais | não |

## Progresso (referência: sprint de consolidação)

| Frente | Antes | Agora | Por quê |
| --- | --- | --- | --- |
| Fundação técnica | 72 | 73 | integração com 4 entregas a mais, manifesto e rollback cobrindo a migração nova |
| Design system | 60 | 62 | auditoria + catraca; dívida medida (63 tamanhos, 67 raios, 22 hitSlop) |
| Mapa | 68 | 69 | cartão salva lugar |
| Presença e check-in | 57 | 57 | — |
| Ficha dos lugares | 37 | 37 | — |
| Feed e social | 25 | 38 | Feed "Agora" implementado e testado localmente; salvar lugar pronto (sem migração aplicada) |
| Perfil (dentro de Feed e social) | — | — | identidade/lugares primeiro |
| Base de lugares | 33 | 33 | sem o arquivo do piloto, nada a avançar com segurança |
| Acessibilidade | 60 | 61 | 0 violações sérias mantido com 4 entregas novas |
| Validação com usuários | 5 | 5 | nenhuma |
| Preparação para lançamento | 30 | 33 | Feed e Perfil coerentes com a promessa |
| **Geral** | ~47 | **~50** | |

## Quanto falta para uma versão pública apresentável

Estimativa: **~35–40% do caminho**, e a maior parte não é código:
1. Publicar a cadeia (decisão sua) e validar no celular.
2. Noite de estreia e o que ela revelar.
3. Base de lugares real (arquivo do piloto).
4. Ficha R3 completa, salvar lugar aplicado, aviso "seu lugar encheu".
5. Passada de design nas telas da fase anterior (mensagens, grupos, story, configurações).

## O que impede chamar de 100%

Validação com pessoas reais (zero até hoje), dados reais no mapa (zero relatos reais), base de lugares além de 69, app nativo (hoje só PWA), telas da fase anterior fora do padrão, e nenhum teste em aparelho físico feito por mim.
