# R2a — Presença em sequência (24/12/2026)

Branch `fomo2/r2a-presenca-sequencial`, a partir da R1 (`fomo2/r1-mapa-premium`, 444c68f). PR em rascunho com base na R1.
Sem migração, sem mudança de schema, RLS, RPC ou regra de negócio. Produção e banco intactos.

## O que o código real mostrou antes da mudança

| Ponto | Encontrado |
| --- | --- |
| `check_in` | Não lê localização: grava presença declarada; upsert por pessoa e rolê (não duplica); janela de 3 h antes a 2 h depois; limite de 10 por dia; modo discreto força anônimo |
| `submit_live_report` | Valida no servidor: rolê acontecendo agora, distância de 200 m, intervalo de 30 min por pessoa e rolê, limite diário; marca o check-in como verificado |
| `live_reports` | `vibe` e `queue` NOT NULL; `music` opcional; coordenada não é gravada |
| Fluxo antigo | "Tô aqui" lia a localização; o check-in voltava para a tela anterior; o relato, aberto à parte, lia a localização de novo |
| Toque duplo | Botões só ficavam desativados na renderização seguinte; o servidor segurava o 2º relato (intervalo), não a 2ª chamada |
| Termos | A folha de aceite sobe por baixo do dedo: o 2º toque de um toque duplo caía em "Agora não" e recusava os Termos sem a pessoa ver (achado nos testes) |

## O que mudou

| Arquivo | Mudança |
| --- | --- |
| `src/app/checkin/[id].tsx` | "Você está no X?", quem vê em três opções numa linha, ação fixa "Tô aqui" embaixo; check-in novo em rolê ao vivo segue direto para o relato |
| `src/app/report/[id].tsx` | "Como está aqui agora?", lotação em destaque (2×2), vibe e fila em chips (obrigatórias), música opcional, ação fixa "Contar", confirmação "o lugar já mudou" |
| `src/features/presence/presenceFix.ts` | Leitura do "Tô aqui" reaproveitada por até 3 min com precisão ≤ 150 m, só em memória |
| `src/features/presence/radioKeys.ts` | Espaço marca opções de escolha única na web |
| `src/features/location/useLocation.ts` | Leitura com precisão; motivo da falha (bloqueada × indisponível) |
| `src/app/aqui.tsx` | Guarda a leitura para o relato |
| `src/features/live/liveEvents.ts` + `useLiveVenues.ts` | Relato aceito recarrega o mapa na hora |
| `src/features/legal/ConsentSheet.tsx` | "Agora não" ignorado nos primeiros 600 ms |
| `src/repositories/mock/*` | Contadores e falhas simuladas, só no modo de demonstração |
| `scripts/presence.test.mjs`, `scripts/lab/r2a-presenca.py`, CI | Testes |

## Como o fluxo funciona

1. Tô aqui: a lista de lugares perto usa uma leitura de localização e a guarda em memória.
2. Escolher o lugar → tela do check-in, com quem vê já escolhido. "Tô aqui" faz o check-in.
3. Rolê acontecendo agora → "Como está aqui agora?" direto. Leitura de até 3 min e boa precisão: não pergunta de novo.
4. Lotação, vibe, fila → "Contar". O servidor valida distância e intervalo como antes.
5. Confirmação: o que a pessoa contou, "presença confirmada", voltar ao mapa (já atualizado) ou ver o rolê.

Toques do lugar escolhido ao relato enviado: 6. Na primeira vez da conta, o aceite dos Termos soma 3 toques, uma vez só.

## Testes

| Caso | Resultado | Nível |
| --- | --- | --- |
| 1. Check-in seguido de relato (escuro, claro, 1280) | 6 toques, 1 leitura de localização, 0 depois do Tô aqui, 1 check-in, 1 relato | navegador local |
| 2. Localização negada | "A localização está bloqueada", Contar desativado | navegador local |
| 3. Localização indisponível | "Não deu para achar sua localização", Contar desativado | navegador local |
| 4. Fora do raio | "Você está a ~7317 m de lá", Contar desativado | navegador local |
| 5. Erro no check-in | fica na tela, nada segue; tentar de novo leva ao relato | navegador local |
| 6. Erro no relato | escolhas mantidas, nenhum relato; tentar de novo envia 1 | navegador local |
| 7. Toques repetidos | duplo toque em Tô aqui e Contar: 1 check-in, 1 envio, 1 relato | navegador local |
| 8. Voltar e reabrir | 2º relato em 30 min recusado com mensagem; 1 aceito | navegador local |
| 8b. Fechar sem contar | check-in fica, nenhum relato | navegador local |
| 9. Sessão expirada | mensagem + botão Entrar, nenhum relato | navegador local |
| 10. Tema claro e escuro | capturas dos dois | navegador local |
| 11. Movimento reduzido | toque sem escala, só opacidade | navegador local |
| 12. Teclado | lotação no 2º Tab, Espaço marca, anel de foco de 3 px | navegador local |
| axe (check-in, Como tá?, enviado; dois temas) | 0 problemas sérios | navegador local |
| Regras (`presence.test.mjs`) | 12/12 | automático |

Os casos 5, 6 e 9 simulam a falha no modo de demonstração; com o servidor de verdade, as mensagens vêm do mapeamento de erros que já existia.

## Pendente

- Preview publicado: não conferido por mim (o endereço da Vercel é bloqueado nesta sessão).
- Aparelho físico e usuários reais: não testados.
- Com o servidor real, só a leitura do navegador local foi exercitada; o caminho no fomo-dev depende do Preview.
- Safari sem a API de permissões: "bloqueada" pode aparecer como "indisponível" (a mensagem cobre os dois).
- O check-in antecipado (até 3 h antes) não leva ao relato, porque o servidor recusa relato fora do horário.
