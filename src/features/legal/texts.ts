/**
 * Termos de Uso e Política de Privacidade da versão de testes.
 * Texto em linguagem simples; revisar com um advogado antes do lançamento público.
 */
export type LegalSection = { title: string; body: string[] };

export const TERMS: { title: string; updated: string; sections: LegalSection[] } = {
  title: 'Termos de Uso',
  updated: '2 de dezembro de 2026',
  sections: [
    { title: 'O que é o FOMO', body: [
      'O FOMO mostra onde a noite está acontecendo agora: rolês, lotação, fila e vibe contadas por quem está lá. Esta é uma versão de testes: recursos podem mudar, falhar ou sair do ar.',
    ] },
    { title: 'Quem pode usar', body: [
      'Só maiores de 18 anos. Ao criar a conta você confirma que tem 18 anos ou mais.',
      'A conta é pessoal. Você responde pelo que for feito com ela.',
    ] },
    { title: 'O que você publica', body: [
      'Fotos, stories, avaliações, relatos e mensagens são seus. Você nos autoriza a exibi-los no app para quem você escolheu (público, seguidores, amigos ou anônimo).',
      'Publique só o que é verdade e o que você tem direito de publicar. Não exponha pessoas sem consentimento, principalmente em fotos.',
    ] },
    { title: 'O que não é permitido', body: [
      'Conteúdo falso para enganar a lotação, assédio, discurso de ódio, nudez, venda de drogas ou de qualquer coisa ilegal, golpes, spam e perfis falsos.',
      'Divulgar a localização de outra pessoa sem ela querer.',
      'Tentar burlar pontos, XP, credibilidade ou check-ins. O servidor confere e pode zerar o que for fraude.',
    ] },
    { title: 'Moderação', body: [
      'Rolês sugeridos passam por moderação antes de aparecer no mapa. Podemos remover conteúdo e suspender contas que quebrem estas regras. Use "Denunciar" em qualquer publicação.',
    ] },
    { title: 'Segurança na noite', body: [
      'Lotação, fila e preço são relatos da comunidade e podem estar errados. Confira com a casa. Beba com responsabilidade, não dirija depois de beber e use o "Volta pra casa" do grupo.',
    ] },
    { title: 'Sua conta', body: [
      'Você pode apagar a conta a qualquer momento em Configurações › Excluir conta. Tudo que é seu sai junto.',
    ] },
    { title: 'Contato', body: [
      'Dúvidas, pedidos e denúncias: Perfil › Reportar problema, dentro do app.',
    ] },
  ],
};

export const PRIVACY: typeof TERMS = {
  title: 'Política de Privacidade',
  updated: '2 de dezembro de 2026',
  sections: [
    { title: 'Resumo', body: [
      'Guardamos o mínimo para o app funcionar, nunca vendemos seus dados e você controla quem vê onde você está.',
    ] },
    { title: 'O que coletamos', body: [
      'Conta: e-mail, @, nome, foto e bio.',
      'O que você publica: posts, stories, avaliações, relatos de lotação, mensagens e grupos.',
      'Check-ins: em qual rolê você está e quem pode ver (público, amigos ou anônimo).',
      'Localização: só quando você permite, para mostrar o que está perto e confirmar presença. O mapa nunca mostra sua posição exata para outras pessoas.',
      'Técnico: tipo de aparelho e erros do app, para corrigir problemas.',
    ] },
    { title: 'Para que usamos', body: [
      'Mostrar rolês e lotação, montar seu feed, avisar seus amigos quando você escolhe, mandar notificações que você ligou e manter a comunidade segura (moderação e antifraude).',
      'Base legal (LGPD): execução do serviço que você pediu, seu consentimento (localização e notificações) e legítimo interesse em segurança e prevenção de fraude.',
    ] },
    { title: 'Quem vê o quê', body: [
      'Você escolhe em cada publicação e check-in. Perfil privado só mostra seu conteúdo para quem você aprovar. No modo discreto, seus check-ins ficam anônimos.',
      'Stories somem dos outros em 24 h e ficam nas suas Memórias, que só você vê. Os que você põe em Destaques continuam visíveis para quem já podia vê-los.',
      'A localização compartilhada num grupo de rolê vale só para o grupo e é apagada depois da noite.',
    ] },
    { title: 'Com quem compartilhamos', body: [
      'Só com quem faz o app funcionar: hospedagem do banco e das fotos (Supabase), do site (Vercel) e o serviço de notificações do seu celular. Não vendemos nem alugamos dados.',
    ] },
    { title: 'Seus direitos', body: [
      'Acessar, corrigir, levar ou apagar seus dados. Corrigir: em Configurações. Apagar tudo: Configurações › Excluir conta. Outros pedidos: Perfil › Reportar problema.',
    ] },
    { title: 'Por quanto tempo', body: [
      'Enquanto sua conta existir. Ao excluir a conta, apagamos perfil, conteúdo e fotos. Registros técnicos de erro são apagados sozinhos em até 30 dias.',
    ] },
  ],
};
