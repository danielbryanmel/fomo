# 1.1 Ao vivo — publicada em produção em 23/12/2026 (21:50–22:10, horário de Brasília)

Autorização do dono: 23/12 às 21:49, PR #8, projeto `eecdustglctcjirfbsrr`, mesmo rito da 1.2.
Antes de começar: 46 migrações (última `20261224002214`, a 1.2); 16 perfis, 69 lugares, 18 check-ins, 17 contas.

## Pré-voo (só leitura)
`preflight-2026-12-23-publicacao.json`: 814 objetos, as 18 chaves da 1.1 **iguais** às do pré-voo anterior
(`preflight-2026-12-23-pos-1.2.json`, mesmo `rest` `30777cfa…`), **0 divergências**.
O script imprime "esperado 812" porque simula o estado pós-1.0; os 2 objetos a mais são da 1.2 (documentado).
PR #8 em `d47ed95`, 32 arquivos: só a 1.1 e os registros da 1.2 que vieram pela branch. CI verde no commit.

## Banco primeiro (o app no ar não chama as funções novas; o app novo precisa delas)
| Passo | Arquivo | Versão em produção | md5 do arquivo | md5 aplicado (sem a quebra de linha final) | Objetos | Verificação |
|---|---|---|---|---|---|---|
| 1 | `20261220000100_ao_vivo.sql` | `20261224005125` | `cb1a1b4c…` | `62ade1d8…` = arquivo sem `\n` final | 814 → 815 | ok, 9/9, resto igual, nenhuma outra chave mudou |
| 2 | `20261220000200_amigos_agora.sql` | `20261224005226` | `742bfc51…` | `03b4c6cb…` = idem | 815 → 818 | ok, 6/6, idem |
| 3 | `20261220000300_private_exec_hardening.sql` | `20261224005257` | `48ab7a80…` | `6b24ce1c…` = idem | 818 → 818 | ok, 4/4, idem |

`node scripts/verify-step.mjs passo-N-antes.json passo-N-depois.json ../../release/1.1/passo-N-…expected.json` → código 0 nos 3.

## App
- PR #8 saiu de rascunho (sem mudar commit) e teve o merge com o sha travado em `d47ed95`: commit `9633f63` na `main`.
- CI da `main` verde (TypeScript, banco PGlite, build de Preview só com o fomo-dev). Deploy de produção da Vercel: sucesso.
- **Pacote publicado** (workflow `verificar-pacote.yml`, run 51477736756, 36 arquivos JS): só
  `https://eecdustglctcjirfbsrr.supabase.co` e uma chave publicável; 0 referências ao fomo-dev; 0 segredos;
  presentes `venue_live`, `venue_friends_now`, `leave_venue` (só existem na 1.1) e os marcadores da 1.2; ausente `profiles(*)`.

## Teste funcional em produção (`teste-funcional.sql`)
Uma transação que termina em erro de propósito; 4 contas sintéticas (e-mail `.invalid`), um lugar e uma noite sintéticos.
Antes, o mesmo roteiro rodou no fomo-dev: 20/20. Em produção: **20/20**.
Depois: 0 contas de teste, 0 lugares de teste, 16 perfis, 69 lugares, 18 check-ins, 17 contas (iguais a antes).

| # | Verificação | Resultado |
|---|---|---|
| 01 | Conta sem aceite dos Termos não registra presença | ok |
| 02 | Amigo mútuo com check-in aparece | ok |
| 03 | Quem não é amigo não aparece pelo nome | ok |
| 04 | Contagem dos demais some abaixo de 3 | ok |
| 05 | Só campos públicos, sem localização | ok |
| 06 | `venue_live` responde com validade e relógio | ok |
| 07 | `venue_live`: check-ins só a partir de 3 | ok |
| 08 | `venue_live`: nenhuma identidade | ok |
| 09 | `venue_live` num lugar real responde | ok |
| 10 | Regra interna de presença não é chamável | ok |
| 11 | Conta continua usando função antiga (`night_ranking`) | ok |
| 12 | "Eu" aparece separado para quem está lá | ok |
| 13 | "Saí" esconde | ok |
| 14 | "Saí" só encerra a própria presença | ok |
| 15 | Novo check-in depois de sair volta a valer | ok |
| 16–18 | Anônimo não lê amigos, não chama "Saí", não lê `venue_live` | ok |
| 19–20 | Anônimo fora das funções antigas (`night_ranking`, `hall_showcase`) | ok |

## Alertas de segurança do Supabase depois
- Funções SECURITY DEFINER executáveis por anônimo: **8 → 1** (`report_client_error`, aberta de propósito: erro antes do login).
- Demais categorias iguais às de 19/12 (73 executáveis por conta, como esperado; proteção de senha vazada desligada; 4 funções sem search_path fixo; extensão no public; 11 tabelas com RLS sem política).

## Não validado nesta etapa
- Tela publicada aberta num navegador: não (o ambiente bloqueia o domínio). API e pacote testados de verdade.
- Rollback: preparado (3 → 2 → 1), **não executado**. Exige autorização.
