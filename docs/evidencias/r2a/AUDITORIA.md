# Auditoria independente da R2a (24/12/2026, noite)

Revisão do commit 457ad4e contra o código real do servidor (`check_in`, `submit_live_report`, `live_reports`)
e do cliente. Correções no commit seguinte, na mesma branch (PR #15). Sem mudança de banco, RLS ou RPC.

| # | Pergunta | Resultado | Ação |
| --- | --- | --- | --- |
| 1 | Fluxo correto fora da demonstração | Correto: `check_in` e `submit_live_report` passam pelo aceite dos Termos no cliente (`CONSENT_GATED`) e no servidor (`require_terms`); `openNight` e `addPlace` também | — |
| 2 | Localização em memória: validade, precisão, privacidade | Só em memória (teste proíbe AsyncStorage/localStorage), 3 min, ≤ 150 m, precisão desconhecida não vale, relógio voltando não vale, descartada após relato aceito | — |
| 3 | Leitura velha ou imprecisa nunca dispensa nova validação | **Problema:** o ponto ficava no estado da tela. Com a tela aberta 20 min (ou app em segundo plano), o relato saía com o ponto antigo | **Corrigido:** antes de enviar, ponto com mais de 3 min é relido; longe → mostra a distância e não envia |
| 4 | 200 m, horário, 30 min e limite diário só no servidor | Servidor inalterado e continua decidindo. **Problema:** a R2a barrava no cliente com o relógio do aparelho (rolê "não acontecendo"), o que podia impedir um relato que o servidor aceitaria | **Corrigido:** o app só barra quando está claramente fora do horário (folga de 30 min); no resto, o servidor decide |
| 5 | Check-in não cria relato | Confirmado: `check_in` só faz upsert em `check_ins` | — |
| 6 | Toque duplo, rede, retomada | Trava em memória + intervalo do servidor. **Problema:** se a resposta do relato se perde na rede e a pessoa tenta de novo, o servidor recusa pelo intervalo e o app mostrava erro, embora o relato valesse | **Corrigido:** recusa por intervalo vira "Seu relato já está valendo" e o mapa recarrega |
| 7 | Proteção de 600 ms dos Termos | Resolve o toque duplo; só ignora recusar (fundo, "Agora não", voltar) nos primeiros 600 ms; aceitar nunca é bloqueado. Leitor de tela leva mais de 600 ms para chegar ao botão | — |
| 8 | Erros, sessão, permissão, indisponível | Mensagens próprias; sessão expirada oferece "Entrar" no relato e abre o login no check-in | — |
| 9 | Atualização do mapa | Recarrega do servidor (não é otimista), então mostra só o que o servidor aceitou | — |
| 10 | Acessibilidade nos componentes reais | **Problema:** vibe, fila e música eram botões dentro de um grupo de rádio (leitor de tela não dizia "marcado") | **Corrigido:** Chip ganhou `role="radio"` com `aria-checked`; lotação e "quem vê" já eram rádios com Espaço |

## Testes acrescentados

- `scripts/presence.test.mjs`: 15 (eram 12) — folga do relógio, releitura de ponto velho, intervalo como "já está valendo".
- `scripts/ui-components.test.mjs`: 23 (eram 22) — Chip como rádio.
- `scripts/lab/r2a-presenca.py`: caso 13 (ponto com mais de 3 min é relido; longe não envia), caso 8 agora espera "Seu relato já está valendo".

## Riscos restantes

- Coordenada vem do aparelho: quem falsifica o GPS falsifica antes e depois da R2a. O servidor não tem como saber; a confiança vem de várias pessoas contando.
- Safari sem API de permissões: "bloqueada" pode aparecer como "indisponível".
- Nada disso foi visto no Preview publicado nem em aparelho físico.
