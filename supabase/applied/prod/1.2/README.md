# 1.2 Privacidade dos perfis — publicada em produção em 23/12/2026 (21:20–21:40, horário de Brasília)

Autorização do dono: 23/12 às 21:16, merge do PR #3 no commit `1eeca1b`, projeto `eecdustglctcjirfbsrr`.
Antes de começar: 45 migrações (última `20261219224342`); 16 perfis, 69 lugares, 18 check-ins.

## Pré-voo (só leitura)
`preflight-2026-12-23.json`: 812 objetos = esperado, as 12 chaves da 1.2 iguais às de 19/12, **0 divergências**.
Igual ao pré-voo de 19/12 (`preflight-2026-12-19.json`, mesmo `rest` `030b3707…`).

## App primeiro (o app da 1.2 funciona com o banco antigo e com o novo)
- PR #3 saiu de rascunho (sem mudar commit) e teve o merge com o sha travado em `1eeca1b`: commit `ab9ee8e` na `main`.
- CI da `main` verde (TypeScript, banco PGlite, build de Preview só com o fomo-dev). Deploy de produção da Vercel: sucesso.
- **Pacote publicado** (workflow só de leitura `verificar-pacote.yml`, run 51472051729, 36 arquivos JS):
  - só `https://eecdustglctcjirfbsrr.supabase.co` e uma chave publicável; 0 referências ao fomo-dev; 0 segredos;
  - presentes: a lista de colunas públicas do app (`is_private, level, xp, credibility_score`) e `my_profile`;
  - ausente: `profiles(*)`.
  - O sha do commit não vai no pacote de produção; a versão foi identificada pelos marcadores que só existem na 1.2.

## Banco (parada automática)
| Passo | Arquivo | Versão em produção | md5 aplicado | md5 do arquivo | Objetos | Verificação |
|---|---|---|---|---|---|---|
| 1 | `20261221000100_profile_privacy.sql` | `20261224002214` | `645a7bf1…` | igual | 812 → 814 | ok, 12/12, resto igual, nenhuma outra chave mudou |

`node scripts/verify-step.mjs passo-1-antes.json passo-1-depois.json ../../release/1.2/passo-1-…expected.json` → ok.

## Teste funcional em produção
Numa transação que terminou em erro de propósito, com 2 contas sintéticas. Conferido depois: 0 contas de teste, 16 perfis,
69 lugares, 18 check-ins (iguais a antes).

| Verificação | Resultado |
|---|---|
| Conta lê o próprio `my_profile()` (com `discreet_mode`) | ok |
| Conta lê colunas públicas de outra conta | ok |
| Conta lê `discreet_mode` de outra conta direto na tabela | recusado (42501) |
| Conta lê `invited_by` direto | recusado (42501) |
| Conta faz `select *` em `profiles` | recusado (42501) |
| `suggested_people(50)`: colunas fora das 16 públicas | nenhuma |
| `inbox()` | responde |
| Conta edita a própria bio | ok |
| Anônimo lê `username` | ok |
| Anônimo lê `invited_by` | recusado (42501) |
| Anônimo chama `my_profile()` | recusado (42501) |

Alerta de segurança do Supabase depois: as mesmas categorias da auditoria de 19/12. `my_profile` aparece na lista de
funções SECURITY DEFINER executáveis por conta, como esperado (devolve só a própria linha). As 8 funções executáveis por
anônimo continuam: a correção delas é da 1.1.

## Não validado nesta etapa
- Tela publicada aberta num navegador: não (o ambiente bloqueia o domínio). API e pacote testados de verdade.
- Rollback: preparado (`supabase/rollback/20261221000100_profile_privacy.rollback.sql`), **não executado**. Exige autorização.
