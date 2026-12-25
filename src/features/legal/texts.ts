/**
 * Fonte ÚNICA dos textos legais (Termos de uso e Política de privacidade) da fase de testes.
 * A página /legal renderiza daqui, e é ela que o aviso de consentimento abre: este é o texto que as pessoas aceitam
 * (versão TERMS_VERSION). Mudou algo importante? Suba TERMS_VERSION em consent.ts para pedir o aceite de novo.
 * Texto em linguagem simples; revisar com um advogado antes do lançamento público.
 * (Até 25/12 havia aqui um rascunho de 02/12 que nunca foi exibido; o texto válido era o da legal.tsx.)
 */
import { LEGAL_OWNER } from '@/config/beta';

export type Block = { h: string; p: string[] };

export const LEGAL_UPDATED = '19 de dezembro de 2026';

/** Termos de uso da fase de testes. Texto simples, em linguagem direta. */
export const TERMS: Block[] = [
  { h: 'O que é o FOMO', p: ['O FOMO mostra onde a noite está acontecendo agora em São Paulo, com lotação, fila e vibe contadas por quem está nos lugares. O app está em fase de testes: pode ter falhas, mudar ou sair do ar sem aviso.'] },
  { h: 'Sua conta', p: ['Você precisa ter 18 anos ou mais. A conta é pessoal: não compartilhe a senha. Você responde pelo que publica e pelo que faz com a sua conta.'] },
  { h: 'O que você publica', p: [
    'Fotos, stories, comentários, avaliações e relatos continuam seus. Ao publicar, você autoriza o FOMO a exibir esse conteúdo dentro do app para as pessoas que você escolheu (público, seguidores ou amigos) e a gerar imagens de compartilhamento quando você pedir.',
    'Só publique o que você tem direito de publicar. Respeite quem aparece nas suas fotos.',
  ] },
  { h: 'Regras de convivência', p: [
    'Não vale: assédio, ódio, ameaça, conteúdo sexual explícito, venda de drogas ou de qualquer coisa ilegal, divulgação de dados de outras pessoas, perfis falsos, relatos falsos de lotação ou de presença e spam.',
    'Rolês sugeridos passam por moderação. Conteúdo que quebra essas regras pode ser removido, e a conta pode ser suspensa. Denuncie pelo menu de qualquer publicação.',
  ] },
  { h: 'Informações dos rolês', p: ['Horários, preços e lotação vêm das casas, de fontes públicas e da comunidade. Confira com o lugar antes de sair. O FOMO não vende ingressos e não responde pelo que acontece nos eventos.'] },
  { h: 'Segurança', p: ['Use os recursos de volta segura do grupo e beba com responsabilidade. Em emergência, ligue 190 (polícia) ou 192 (SAMU).'] },
  { h: 'Mudanças', p: ['Estes termos podem mudar. Quando a mudança for importante, avisamos no app.'] },
];

/** Política de privacidade (LGPD): o que o app de fato coleta e por quê. */
export const PRIVACY: Block[] = [
  { h: 'Quem cuida dos seus dados', p: [
    `Responsável pelos dados tratados no FOMO: ${LEGAL_OWNER.name}.${LEGAL_OWNER.email ? ` Contato: ${LEGAL_OWNER.email}.` : ''} Você também pode falar com a gente pelo "Reportar problema", em Configurações.`,
  ] },
  { h: 'O que coletamos', p: [
    'Conta: e-mail, senha (guardada só como hash criptografado), @, nome, foto, bio e cidade.',
    'O que você publica: posts, fotos, stories (inclusive os guardados em Memórias e Destaques), comentários, avaliações, relatos de lotação, check-ins, grupos e mensagens.',
    'Localização: só quando você permite e só para mostrar o que está perto, confirmar um check-in ou compartilhar com um grupo, se você ligar. A localização exata não aparece no seu perfil nem no check-in.',
    'Fotos: a localização gravada dentro da foto (metadados) é removida antes do envio.',
    'Uso do app: o que você faz no app (abrir o mapa, buscar, escolher categoria, abrir um lugar, pedir rota, contar como está, fazer check-in) e quanto tempo o mapa levou para carregar, ligados à sua conta. Não guardamos o texto que você busca (só o tamanho), nem sua localização nesses registros. Você pode desligar quando quiser em Configurações > "Ajudar a melhorar o app": paramos de registrar e apagamos na hora o que já tinha sido registrado.',
    'Erros: tela, tipo de aparelho e versão do app quando algo dá errado, e as inscrições de notificação do seu navegador, se você ativar.',
    'Senha: ao criar ou trocar a senha, conferimos se ela já vazou em outros sites consultando um serviço público (Have I Been Pwned) só com os 5 primeiros caracteres de um código da senha. A senha nunca sai do aparelho.',
    'Cards para compartilhar (retrospectiva e posts) são montados no seu aparelho; só saem dele se você escolher compartilhar.',
  ] },
  { h: 'Para que usamos', p: ['Para o app funcionar (mapa, lotação, feed, grupos, notificações), para segurança e moderação, para corrigir falhas e para medir e melhorar o app (o que é usado, onde as pessoas desistem, se o mapa abre rápido). Os registros de uso se baseiam no legítimo interesse de manter o app funcionando bem (LGPD, art. 7º, IX), sempre com a opção de desligar. Não vendemos seus dados e não mostramos anúncios com base neles.'] },
  { h: 'Quem vê o quê', p: ['Você escolhe a visibilidade de cada post, story e check-in: público, seguidores, só amigos ou anônimo. No modo anônimo, você soma na lotação sem aparecer. O modo discreto deixa tudo anônimo de uma vez.'] },
  { h: 'Onde os dados ficam', p: ['Em provedores de nuvem contratados para hospedar o app e o banco de dados, que podem guardar dados fora do Brasil, com as proteções exigidas pela LGPD.'] },
  { h: 'Por quanto tempo', p: ['Enquanto sua conta existir. Stories somem para os outros em 24 h, mas ficam nas suas Memórias até você apagar (e nos Destaques que você criar). Localização compartilhada com grupos some sozinha no fim do compartilhamento. Registros de erro são apagados em até 30 dias e registros de uso, automaticamente, em 90 dias (ou na hora, se você excluir a conta).'] },
  { h: 'Seus direitos', p: ['Você pode ver e corrigir seus dados no app e apagar publicações e stories. Para apagar tudo, use Configurações › Excluir conta: sai na hora. Para pedir uma cópia dos dados ou outro pedido, use "Reportar problema" em Configurações. Respondemos em até 15 dias.'] },
];
