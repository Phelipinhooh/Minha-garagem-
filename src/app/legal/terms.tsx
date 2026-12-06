import { LegalDocumentView } from '@/components/legal/LegalDocumentView';
import { Screen } from '@/components/ui/Screen';
import { legalDocuments } from '@/content/legal';

/** Termos de Uso: abertos com ou sem conta. */
export default function TermsScreen() {
  return (
    <Screen scroll>
      <LegalDocumentView document={legalDocuments.terms} />
    </Screen>
  );
}
