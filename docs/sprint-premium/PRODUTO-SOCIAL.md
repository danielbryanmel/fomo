# Experiência social e recorrência — avaliação (24/12)

Critério: cada item tem de aumentar **contribuição real** (relatos, check-ins) ou **recorrência** (voltar na próxima noite), e dizer de onde vêm os dados.

| # | Proposta | Efeito esperado | Dados | Precisa de | Estado |
| --- | --- | --- | --- | --- | --- |
| 1 | **Primeiro relato guiado** (3 passos no mapa vazio, some depois do 1º envio) | contribuição | local (aparelho) | — | **feito** (#20) |
| 2 | **Feed "Agora"** (amigos na rua, mais movimentado, como está) | recorrência | `venues_live_in_bounds`, `venue_friends_now` | — | **feito** (#24) |
| 3 | **Salvar lugar** + aba Lugares em Quero ir | intenção → volta | `saved_venues` | migração (pronta, não aplicada) | **pronto para aplicar** (#26) |
| 4 | **"O lugar que você salvou encheu"** (push quando um salvo passa a Cheio/Lotado com relato fresco, no máximo 1 por noite) | recorrência forte | `saved_venues` + relatos + `push-dispatch` | #26 aplicado + regra no job de push (migração) | proposta |
| 5 | **Convite depois do primeiro relato** ("Chama quem tá aqui com você") | contribuição em cadeia | convite com prévia (já existe) | só tela | proposta (1 dia) |
| 6 | **Compartilhar lugar** (ficha → link com prévia "Lotado há 5 min no X") | aquisição | `api/og.js` + `venue_live` | estender a prévia para `/venue/[id]` | proposta |
| 7 | **"Confirmado pela galera"** após check-in de 3 pessoas diferentes | confiança na base | `check_ins` | função de leitura (migração) | proposta |
| 8 | **Listas** (públicas/privadas) | descoberta social | tabela nova | migração + moderação | depois de 3 ter uso |
| 9 | **Amigos na rua em qualquer lugar** (não só onde há relato) | recorrência | função por área | migração + revisão de privacidade | depois |

## O que NÃO fazer agora

- Notificações genéricas ("tem rolê hoje!"): sem relato real, viram ruído e o usuário desliga.
- Listas antes de "salvar lugar" ter uso.
- Ranking/XP mais visível: com 0 relatos reais, mede nada.

## Recomendação

Ordem: (5) convite pós-relato → (3) aplicar salvar lugar → (4) aviso "seu lugar encheu" → (6) compartilhar lugar. As três primeiras cabem antes da noite de estreia; a 4 é o primeiro motivo real para voltar sem ser lembrado por um amigo.
