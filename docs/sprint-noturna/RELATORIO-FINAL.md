# Sprint noturna 24/12 — relatório final

Nada foi para produção: sem merge na `main`, sem deploy de produção, sem migração, sem dado alterado. Produção só foi consultada (leitura).

## A. O que foi feito

| Frente | Tipo | Onde |
| --- | --- | --- |
| Auditoria R2a (10 perguntas) + correções: leitura velha (> 3 min) refeita antes de enviar, checagem de horário menos rígida no cliente (o servidor decide), "já informou" vira estado próprio, mapa atualiza após relato, toque duplo nos Termos | auditoria + implementação | PR #15, commit 07fead2, `docs/evidencias/r2a/AUDITORIA.md` |
| R1.1 · refino do mapa (12 itens da auditoria pós-R1 + contraste do "Cheio") | implementação | PR #16, branch `fomo2/r1-1-mapa-refino`, `docs/evidencias/r1-1/RELATORIO.md` |
| Avaliação de pins conhecidos na GPU | documentação (decisão: ainda não; gatilho ~300 por tela) | idem |
| R3 · ficha do lugar: auditoria, dados existentes × faltantes, proposta de hierarquia e estados, estrutura inicial | auditoria + implementação inicial | PR #17, branch `fomo2/r3-ficha-lugar`, `docs/evidencias/r3/RELATORIO.md` |
| Protótipos da R3 | capturas do build de laboratório com os componentes reais (não fiz prancha nova no canvas) | `docs/evidencias/r3/*.jpg` |
| Base de lugares | auditoria (leitura em produção e fomo-dev); nada importado | `docs/sprint-noturna/base-de-lugares.md` |
| Primeiros usuários | revisão + lista priorizada | `docs/sprint-noturna/primeiros-usuarios.md` |

## B. O que foi testado

| Nível | R2a | R1.1 | R3 |
| --- | --- | --- | --- |
| Automatizado | presença 15, componentes 23, tokens 23; CI verde | r1-mapa 10, r1-1-mapa 9 (novo), area-cache 6 (novo), tokens 23; CI verde | r3-ficha 7 (novo); CI verde |
| Build local | sim | sim | sim |
| Navegador (build local, dados de demonstração) | 13 cenários (toques, erros, sessão, teclado, movimento reduzido), axe | antes × depois em 390/1280, dois temas, densidades 69/1k/3k/9k, desempenho a 1× e 4×, axe, consultas de área contadas | 4 estados no escuro, 2 no claro, antes × depois, 320 px, axe |
| Preview publicado | build da Vercel: sucesso | sucesso | sucesso no CI; Vercel ainda pendente quando conferi |
| Preview **aberto e visto** | não (domínio bloqueado nesta sessão) | não | não |
| Aparelho físico | não | não | não |
| Usuários | não | não | não |

Comandos: `npx tsc --noEmit`; `node --test` / `node --experimental-strip-types --test` em `scripts/*.test.mjs`; `python3 scripts/lab/r2a-presenca.py`, `scripts/lab/r1-1-mapa.py`, `scripts/lab/r3-ficha.py`, `scripts/lab/mapa-desempenho.py`.

## C. Pendente e o que depende de você

1. **Ver os Previews no iPhone** (R1.1 e R3) — é o nível 3/4 que eu não consigo daqui.
2. **Aprovar a ordem de merge**: R0 (#13) → R1 (#14) → R2a (#15) → R1.1 (#16) e R3 (#17). Quanto mais tempo empilhado, mais rebase.
3. **R2b** (vibe e fila opcionais): precisa de migração e da sua autorização. Não mexi na regra.
4. **Base Overture**: liberar um domínio ou anexar o `piloto.jsonl`; decidir se relato em lugar importado promove o lugar.
5. **Noite de teste com 5–10 amigos** — o único jeito de chegar ao nível "validado com usuários".
6. Medir a abertura do mapa num celular médio (possível +0,5–0,9 s com CPU 4×, ver R1.1).

## D. Estado de cada entrega

| Entrega | Estado |
| --- | --- |
| R0 · fundação | Preview publicado · aguardando validação humana (você já viu no iPhone) |
| R1 · mapa | Preview publicado · aguardando validação humana |
| R2a · presença | Testado localmente · Preview publicado (não aberto por mim) · aguardando validação humana |
| R1.1 · refino do mapa | Testado localmente · Preview publicado · aguardando validação humana |
| R3 · ficha (estrutura inicial) | Implementado · testado localmente · Preview em publicação |
| R2b · relato de um toque | Não iniciado (depende de autorização) |
| Base Overture (piloto no fomo-dev) | Em andamento — processo pronto, bloqueado pelo arquivo |
| Revisão para primeiros usuários | Documentação concluída |

## E. Progresso estimado

Critério: só conta o que funciona, está integrado e testado; branch sem merge conta pela metade do que valeria publicada.

| Frente | % | O que mudou nesta noite |
| --- | --- | --- |
| Fundação técnica | 70 | CI com mais 3 suítes; cache por área; dívida do arquivo do mapa paga |
| Design system | 55 | barra de abas e lista no R0; contraste corrigido; ainda há ~46 arquivos com tamanho de letra solto |
| Mapa | 65 | 12 problemas da auditoria resolvidos, medidos; falta Preview/aparelho e merge |
| Presença | 55 | R2a auditada e corrigida; falta R2b (migração) e uso real |
| Ficha de lugar | 35 | estados testados, hierarquia nova, "Tô aqui" fixo; falta linha da noite nova, salvar lugar, amigos que já foram |
| Feed e social | 25 | sem mudança (de propósito) |
| Base de lugares | 30 | auditoria e decisões; importação ainda bloqueada |
| Validação e lançamento | 10 | lista de bloqueadores pronta; zero validação com pessoas |
| **Geral** | **~45** | avanço real em mapa, presença e ficha; o que trava o lançamento não é código, é dado real e uso |

## F. Próxima recomendação

**Uma noite de teste com 5–10 amigos, depois de publicar R0 → R2a → R1.1.** Nenhuma tela nova muda o fato de que produção não tem relato real. Antes dela: o estado vazio honesto do mapa e a introdução coerente (itens A2 e A3 de `primeiros-usuarios.md`, 1–2 dias, sem banco). Em seguida, R2b com sua autorização.
