import { legalVersions } from '@/config/legal';

import { privacyV1 } from './privacy-v1';
import { termsV1 } from './terms-v1';

export type LegalDocumentId = 'terms' | 'privacy';

export interface LegalDocument {
  id: LegalDocumentId;
  title: string;
  version: string;
  markdown: string;
  /** Arquivo gerado para revisão jurídica (npm run legal:export). */
  exportFile: string;
}

export const legalDocuments: Record<LegalDocumentId, LegalDocument> = {
  terms: {
    id: 'terms',
    title: 'Termos de Uso',
    version: legalVersions.termsOfUse,
    markdown: termsV1,
    exportFile: 'docs/legal/termos-v1.md',
  },
  privacy: {
    id: 'privacy',
    title: 'Política de Privacidade',
    version: legalVersions.privacyPolicy,
    markdown: privacyV1,
    exportFile: 'docs/legal/privacidade-v1.md',
  },
};

export const DRAFT_NOTICE = 'Rascunho v1 — sujeito a revisão jurídica.';
