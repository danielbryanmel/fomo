/** Fase de testes. Quem cria conta até esta data ganha o selo de Fundador para sempre. */
export const FOUNDER_UNTIL = '2027-02-01T00:00:00-03:00';
export const isFounder = (p: { createdAt?: string; isDemo?: boolean }) =>
  !p.isDemo && !!p.createdAt && new Date(p.createdAt).getTime() < new Date(FOUNDER_UNTIL).getTime();

/** Contato do responsável pelos dados (LGPD). Preencha com o nome/CNPJ e o e-mail reais antes de abrir ao público. */
export const LEGAL_OWNER = { name: 'Richard Daniel', email: 'bydank4real@gmail.com' };
