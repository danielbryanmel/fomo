# Release 1.1 Ao vivo — plano de publicação (preparado em 19/12/2026)

Branch `fomo2/1.1-ao-vivo` (contém a 1.0 publicada, o registro dela e a 1.2). Ordem de produção: **1.0 (publicada) → 1.2 → 1.1**.

## Auditoria de 19/12, depois da 1.0 publicada
- **Pré-voo em produção** (só leitura, `scripts/preflight-1.1.mjs`, evidência em `supabase/applied/prod/1.1/preflight-2026-12-19.json`):
  as 18 chaves que a 1.1 toca, **0 divergências**, 812 objetos = esperado para o estado pós-1.0. As chaves da 1.1 e as da 1.2
  não se cruzam (conferido), então a 1.2 antes não muda este pré-voo; no dia, refazer depois da 1.2 (esperado: 814).
- 516 testes no PGlite e no PostgreSQL 17.12, 37 de ferramentas, `tsc` limpo.
- Itens conferidos nos testes permanentes:
  - um voto por pessoa e confiança só no servidor;
  - amigos lá agora: só amigos mútuos, check-in mais recente, 3 h, "Saí", modo discreto, bloqueio, contagem só a partir de 3, sem localização;
  - anônimo fora;
  - funções internas fechadas;
  - RLS em todas as tabelas. Nada aplicado em produção.

## Pré-voo depois da 1.2 publicada (23/12/2026, só leitura)
- Produção com a 1.2 aplicada (`20261224002214`): **814 objetos**, que é o esperado para o estado pós-1.2.
- As 18 chaves que a 1.1 toca: **0 divergências**, códigos idênticos aos de 19/12
  (`supabase/applied/prod/1.1/preflight-2026-12-23-pos-1.2.json`). O script ainda imprime "esperado 812" porque simula o
  estado pós-1.0; a diferença de 2 objetos são `my_profile` e `public_profile_json`, da 1.2.
- Branch atualizada com a `main` (merge `ab9ee8e`) e com o registro da 1.2; histórico de migrações: pendentes só as 3 da 1.1.
- **Não executada.** Depende de autorização específica.

## O que entra
- Bloco "Agora" na ficha do lugar: lotação, vibe, fila e som, um voto por pessoa, confiança calculada no servidor,
  linha do tempo só com horas que tiveram relato, aviso de "pode ter mudado" depois de 30 min e sumiço aos 90 min.
- **Amigos lá agora:** amigos mútuos com check-in visível, botão "Saí", presença de até 3 h. Os demais aparecem só
  como contagem, e só a partir de 3.
- Segurança:
  - anônimo deixa de chamar 7 funções antigas;
  - 4 funções internas ficam fechadas para o app.

## Pré-voo (no dia, só leitura)
- `get_project` (fomo, 17.12) e histórico com as 45 migrações da 1.0 já registradas.
- Retrato compacto: 814 objetos, que é o estado final da 1.2 (o comparador conta `tp:` e `gc:`).

## Bloco A — banco (parada automática entre passos)
| Passo | Arquivo | Objetos | Esperado | Rollback |
|---|---|---|---|---|
| 1 | `20261220000100_ao_vivo.sql` | 9 | `supabase/release/1.1/passo-1-…` | `supabase/rollback/20261220000100_ao_vivo.rollback.sql` |
| 2 | `20261220000200_amigos_agora.sql` | 6 (inclui a coluna `check_ins.left_at`) | `passo-2-…` | `…amigos_agora.rollback.sql` |
| 3 | `20261220000300_private_exec_hardening.sql` | 4 | `passo-3-…` | `…private_exec_hardening.rollback.sql` |

O total vai de 814 para 818 objetos; os demais são alterações. O procedimento é o da 1.0: `--compact-sql`
antes e depois, `apply_migration` com o arquivo original, `--verify-compact` com código 0 e o registro em
`migration-history.json`.

**O banco pode ir antes do app.**
- `venue_live`, `venue_friends_now` e `leave_venue` são funções novas que o app no ar não chama.
- A mudança em `check_in` só limpa `left_at`.
- As funções que deixam de aceitar anônimo não são chamadas sem login (conferido na 1.1).

## Bloco B — app
4. Merge da 1.1 na `main` (depois da 1.0) → deploy da Vercel → CI verde.
5. Pacote: Supabase de produção e 0 segredos.
6. Teste em transação desfeita, com 2 contas sintéticas:
   - check-in com aceite;
   - o amigo vê;
   - quem não é amigo não vê;
   - "Saí" esconde;
   - anônimo recebe 401;
   - `venue_live` coerente.

   É o mesmo roteiro que rodou no fomo-dev em 19/12.

## Evidências (fomo-dev / repositório)
- 516 testes no PGlite e no PostgreSQL 17.12 (com a 1.2), 0 falhas.
- 37 testes de comparador, rollback, frescor e colunas de perfil; os rollbacks voltam ao schema exato.
- fomo-dev com as 3 migrações aplicadas. Os 10 objetos conferidos são iguais ao repositório e o total é 804,
  igual ao esperado.
- Teste de ponta a ponta no fomo-dev (com a API real das funções, em transação desfeita): aprovado.

## Rollback
- App: Promote do deploy da 1.0.
- Banco: 3 → 2 → 1, com autorização. O rollback 2 remove `left_at`; o check-in continua.
