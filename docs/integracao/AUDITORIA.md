# Auditoria de integração (24/12)

Branch `fomo2/integracao-r` = **só verificação** (não mesclar): junta, em ordem, todos os PRs da fase R sobre `main` para provar que funcionam juntos. Nenhum merge na `main`.

## PRs abertos e dependências

```
main (9633f63, publicada)
 ├─ #13 R0 fundação ─ #14 R1 mapa ─ #15 R2a presença ─┬─ #16 R1.1 mapa ─ #19 A11y ─ #20 Primeira experiência ─ #22 Visual
 │                                                      └─ #17 R3 ficha
 ├─ #18 Docs da sprint noturna (só docs)
 ├─ #10 registro-1.1 (só registros de produção: supabase/applied, migration-history)
 ├─ #6  B1 medição (24 commits atrás da main; superado)
 └─ 1.1 (mesclada) ─ #9 B2 base importada ─ #21 B2c base estática
                    └─ #5 D0 ─ #11 E1 ─ #12 E2   (superados pela R1)
```

## Resultado da integração

| Passo | Resultado |
| --- | --- |
| R2a + R1.1 + A11y + Primeira experiência + Visual | sem conflito |
| + R3 | **1 conflito**: `venue/[id].tsx`, linha da imagem de capa (A11y pôs `alt=""`, R3 pôs descrição). Resolvido com a descrição da R3 |
| + registro-1.1 + docs | sem conflito |
| Regra nova da A11y pegou um problema da R3 | "Como chegar" com fundo escuro fixo e ícone do tema — corrigido na própria R3 (commit no #17) |
| `tsc` | ok |
| Testes de script | **182** passando, 0 falhas (17 arquivos) |
| Banco (PGlite) | **516** passando, 0 falhas; manifesto: 46 migrações, nenhuma pendente |
| Navegador — varredura | **100 telas** (25 × 390/1280 × escuro/claro): **0** violações sérias/críticas do axe; sem rolagem lateral |
| Navegador — presença (R2a) | fluxo completo em 6 toques nos dois temas e em 1280; reabrir em 30 min não duplica; toques repetidos = 1 check-in, 1 relato |
| Navegador — ficha (R3) e mapa (R1.1) | sem violação séria; 0 consultas de área em 6 arrastes curtos |

## Ordem de integração recomendada

1. **#10 registro-1.1** (só registros; independe do resto).
2. **#13 R0 → #14 R1 → #15 R2a** (cadeia original).
3. **#16 R1.1 → #19 A11y → #20 Primeira experiência → #22 Visual**.
4. **#17 R3** (rebase sobre o passo 3; o único conflito é a linha acima).
5. **#18 Docs** a qualquer momento.

Mesclar com "merge" (não squash) preserva a cadeia e evita rebase em cascata. Cada passo publica em produção (push na `main` = deploy): recomendo publicar 1–3 de uma vez, conferir no celular, e depois 4.

## PRs que recomendo fechar (decisão sua)

| PR | Por quê |
| --- | --- |
| #5 D0, #11 E1, #12 E2 | O conteúdo foi trazido para a R1 e evoluiu lá (`ExploreMap.web.tsx`, `BasePeekCard`, `CategoryBadge` diferem). Mesclar os três agora reintroduziria versões antigas |
| #6 B1 medição | 24 commits atrás da `main`; a medição já foi registrada nos documentos |

## Riscos

- **Cadeia longa** (8 PRs empilhados): cada mudança numa base exige rebase acima. Quanto antes 1–3 entrarem, menor o custo.
- **#9 B2** tem 56 arquivos de build (`.auth-dist/`) e `__pycache__` commitados por engano: limpar antes de mesclar.
- Nada disto foi visto no Preview publicado nem em aparelho por mim.


## Atualização (24/12, tarde) — R5, R6, R4 e Design system

Entraram na árvore: #24 R5 Feed, #25 R6 Perfil, #26 R4 Salvar lugar, #27 Design system (todos irmãos sobre #22).

| Passo | Resultado |
| --- | --- |
| Conflitos | só **linhas novas no CI** (cada PR acrescenta seu teste no mesmo ponto: manter todas) e **manifesto de migrações** + teste do manifesto (registro-1.1 marca as três migrações de 20/12 como aplicadas; R4 acrescenta `saved_venues` pendente). Resolvidos na integração |
| `tsc` | ok |
| Testes de script | 21 arquivos, todos passando (inclui a11y, catraca do DS, feed, perfil, salvar lugar, ficha) |
| Banco (PGlite) | **525** passando, 0 falhas; manifesto: 47 migrações, **1 pendente (`saved_venues`, não aplicada)** |
| Varredura | 100 telas, **0** violações sérias do axe; sem rolagem lateral |
| Presença | 6 toques, sem duplicar |
| Salvar lugar (modo demonstração) | salvar → Quero ir · Lugares → tirar, nos dois temas |

Ordem de merge atualizada: … → #22 → (#24, #25, #27 em qualquer ordem) → #17 R3 → **#26 R4 só junto com a migração aplicada** (sem ela o botão some, mas o PR carrega a migração pendente no manifesto).
