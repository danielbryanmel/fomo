# Noite de estreia — primeiro teste com 5 a 10 pessoas

Objetivo único: descobrir se pessoas reais **entendem** o FOMO, **conseguem** contar como está um lugar e **querem abrir de novo** na noite seguinte. Não é lançamento, não é divulgação.

Ponto de partida (produção, só leitura, 24/12): nos últimos 30 dias, 4 pessoas abriram o app, 15 aberturas do mapa, 1 check-in, **0 relatos reais**. (Os 53 relatos que existem na tabela são de rolês de demonstração.) Qualquer relato na noite de estreia já é o primeiro do produto.

## 1. O que precisa estar publicado antes (depende de você)

| Ordem | PR | Por que é necessário na noite |
| --- | --- | --- |
| 1 | #13 R0 · fundação | base das telas |
| 2 | #14 R1 · mapa | mapa atual |
| 3 | #15 R2a · presença | "Tô aqui → Como tá?" em sequência, sem pedir localização duas vezes; corrige o toque duplo que recusava os Termos |
| 4 | #16 R1.1 · refino do mapa | folha menor, lista nova, contraste |
| 5 | #19 A11y | folha do mapa acessível, alvos de 44 px |
| 6 | #20 Primeira experiência | introdução honesta e mapa vazio que convida — **o mais importante para quem chega** |
| opcional | #17 R3 · ficha | "Tô aqui" fixo na ficha |

Sem migração. Tudo isso é cliente. Antes da noite: abrir no seu iPhone e num Android, fazer o fluxo completo uma vez em casa (o servidor recusa relato a mais de 200 m — teste num lugar da lista).

## 2. Lugares (rota a pé, Pinheiros / Vila Madalena)

Critério: coordenada com número (o relato valida 200 m), fonte conferida, abertos à noite, até ~1 km entre si, categorias diferentes.

| Lugar | Tipo | Por quê |
| --- | --- | --- |
| Ó do Borogodó | samba | movimento garantido de sexta/sábado |
| Boca de Ouro | bar | ponto de encontro |
| Guarita Bar | bar | pertinho do Bar do Juarez e do Bec |
| Bec Bar | bar | fecha a rota em Pinheiros |
| Trabuca Bar | bar | alternativa a 100 m do Bec |
| Vila 567 | balada | para quem estica |

Todos com `geo_precision = numero` e fonte (consulta só de leitura em produção). Evitar os 25 lugares com ponto aproximado — o "Tô aqui" pode dizer "você está longe" mesmo estando na porta.

Alternativa Centro/Baixo Augusta: Caixote, Bar do Netão, Augusta 472, Le Rêve, Bar da Dona Onça.

## 3. Convite compartilhável

Já existe: tela **Convidar** (`/convidar`) com link pessoal e prévia (`api/og.js`). Mensagem sugerida (WhatsApp):

> Tô testando um app que mostra onde a noite tá boa agora — quem tá no lugar conta como tá (lotação, fila, vibe). Sábado vamos pelos bares de Pinheiros e quero que você teste comigo. Abre esse link, cria a conta e na hora a gente usa junto: [link do Convidar]

Uma pessoa por convite, conta criada **antes** da noite (evita cadastro na fila do bar).

## 4. Orientação para quem participa (cartão de 30 segundos)

1. Instale como app (Safari → Compartilhar → Adicionar à Tela de Início).
2. Chegou num lugar da rota? **Tô aqui** → confirma → **Como tá?** (lotação, fila, vibe) → Contar.
3. Mudou de lugar ou passou 30 min? Conte de novo.
4. Abra o mapa de vez em quando: veja os outros lugares acendendo.
5. Não precisa postar foto nem seguir ninguém.

Privacidade em uma frase: "a localização é lida uma vez, na hora do Tô aqui, e não fica guardada; seu check-in aparece só para amigos."

## 5. Roteiro da noite

| Hora | O quê |
| --- | --- |
| 21h | Todos no primeiro lugar. Você faz o fluxo junto com quem tiver dúvida (observe, não ajude antes de pedirem) |
| 21h–23h | Rota; cada um conta como está ao chegar em cada lugar |
| 22h e 23h30 | Você roda `acompanhamento.sql` (só contagens) |
| Fim | Formulário de 2 minutos (abaixo) |
| Dia seguinte, 21h | **Não avisar nada.** Medir quem abre sozinho |

## 6. Como acompanhar

`docs/noite-de-estreia/acompanhamento.sql` — somente leitura, só contagens, sem id/nome/e-mail, exclui rolês de demonstração. Testado em produção com a janela dos últimos 30 dias (resultado: 4 pessoas, 15 aberturas, 1 check-in, 0 relatos). Funil: abriram → começaram check-in → check-in → começaram relato → relataram; minutos entre check-in e relato; relatos por hora.

## 7. Como medir se entenderam e gostaram

**Comportamento (o que vale mais):**

| Sinal | Bom | Ruim |
| --- | --- | --- |
| Pessoas que mandaram ≥ 1 relato | ≥ 70% | < 50% → fluxo ou motivo falhou |
| Relatos por pessoa | ≥ 2 | 1 = fizeram por obrigação |
| Check-in → relato | ≥ 80% e < 2 min | abandono no meio = problema de tela |
| Abriram no dia seguinte sem aviso | ≥ 3 pessoas | 0–1 = sem valor percebido |

**Formulário (5 perguntas, ao fim da noite):**
1. Em uma frase, pra que serve o FOMO? (aberta — mede entendimento)
2. De 0 a 10, quanto você usaria numa noite normal?
3. O que travou ou confundiu? (aberta)
4. Você confiou no que os outros contaram? (sim / mais ou menos / não)
5. Chamaria um amigo pra usar? (sim / talvez / não)

**Observação (você anota):** onde as pessoas hesitaram; se alguém pediu ajuda; se alguém abriu o mapa sem ser lembrado.

## 8. O que NÃO fazer

- Criar relato, check-in ou lugar "de teste" em produção.
- Ligar o modo demonstração.
- Contar como está um lugar onde não está (o servidor recusa, mas a tentativa estraga a medição).
- Mostrar o app para mais gente antes de ver o resultado.

## 9. Depois

Uma página com: os números do funil, as 5 respostas agrupadas, 3 problemas mais citados. A próxima entrega sai disso, não do roadmap.
