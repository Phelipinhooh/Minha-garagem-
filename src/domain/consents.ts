/**
 * Regras do portão de consentimento (LGPD). Puras e testáveis.
 * Uso essencial depende só de Termos + Privacidade; marketing é opcional.
 */
export type ConsentType = 'terms_of_use' | 'privacy_policy' | 'marketing';

export interface ConsentState {
  consent_type: ConsentType | string;
  document_version: string;
  accepted: boolean;
}

export interface RequiredVersions {
  termsOfUse: string;
  privacyPolicy: string;
}

/** Documentos obrigatórios que ainda faltam aceitar na versão vigente. */
export function missingRequiredConsents(current: ConsentState[], required: RequiredVersions): ConsentType[] {
  const accepted = (type: ConsentType, version: string) =>
    current.some((c) => c.consent_type === type && c.accepted && c.document_version === version);
  const missing: ConsentType[] = [];
  if (!accepted('terms_of_use', required.termsOfUse)) missing.push('terms_of_use');
  if (!accepted('privacy_policy', required.privacyPolicy)) missing.push('privacy_policy');
  return missing;
}

export function needsConsentUpdate(current: ConsentState[], required: RequiredVersions): boolean {
  return missingRequiredConsents(current, required).length > 0;
}

export function isMarketingAccepted(current: ConsentState[]): boolean {
  return current.some((c) => c.consent_type === 'marketing' && c.accepted);
}

export const consentLabels: Record<ConsentType, string> = {
  terms_of_use: 'Termos de Uso',
  privacy_policy: 'Política de Privacidade',
  marketing: 'Comunicações de marketing',
};
