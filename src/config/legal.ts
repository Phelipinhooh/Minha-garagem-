/**
 * Versões vigentes dos documentos jurídicos (D13: rascunhos v1 sujeitos a
 * revisão jurídica). Ao publicar uma versão nova, altere aqui e crie o texto
 * em src/content/legal/: o app pede um novo aceite a todos (portão de
 * consentimento) e o histórico anterior é preservado.
 */
export const legalVersions = {
  termsOfUse: 'v1',
  privacyPolicy: 'v1',
  marketing: 'v1',
} as const;

/**
 * Canal de privacidade do controlador (LGPD, art. 41). PENDENTE (P4): o
 * proprietário informa o contato. Enquanto vazio, o app mostra "em definição".
 */
export const privacyContactEmail = '';

export const privacyContactLabel = privacyContactEmail || 'canal de privacidade em definição pelo responsável pelo app';
