import { LegalDocumentView } from '@/components/legal/LegalDocumentView';
import { Screen } from '@/components/ui/Screen';
import { legalDocuments } from '@/content/legal';

/** Política de Privacidade: aberta com ou sem conta. */
export default function PrivacyPolicyScreen() {
  return (
    <Screen scroll>
      <LegalDocumentView document={legalDocuments.privacy} />
    </Screen>
  );
}
