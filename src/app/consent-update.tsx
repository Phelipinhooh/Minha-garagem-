import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Checkbox } from '@/components/forms/Checkbox';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextLink } from '@/components/ui/TextLink';
import { legalDocuments } from '@/content/legal';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAcceptCurrentDocuments } from '@/features/consents/useConsents';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

/**
 * Portão de consentimento: aparece quando a conta não tem o aceite das
 * versões vigentes dos Termos e da Política (versão nova ou conta criada
 * fora do app). Sem o aceite, o uso essencial fica bloqueado; dá para sair.
 */
export default function ConsentUpdateScreen() {
  const { signOut } = useAuth();
  const accept = useAcceptCurrentDocuments();
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const onAccept = () => {
    if (!terms || !privacy) {
      setShowErrors(true);
      return;
    }
    accept.mutate();
  };

  return (
    <Screen scroll contentStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        Atualizamos nossos documentos
      </Text>
      <Text style={styles.text}>
        Para continuar usando o Minha Garagem, leia e aceite a versão atual dos Termos de Uso e da Política de Privacidade.
      </Text>
      <Card>
        <View style={styles.row}>
          <TextLink label={`Ler os ${legalDocuments.terms.title} (${legalDocuments.terms.version})`} align="left" onPress={() => router.push('/legal/terms')} />
          <Checkbox
            label="Li e aceito os Termos de Uso"
            checked={terms}
            onChange={setTerms}
            error={showErrors && !terms ? 'É preciso aceitar os Termos de Uso.' : undefined}
            testID="consent-update-terms"
          />
        </View>
        <View style={styles.row}>
          <TextLink
            label={`Ler a ${legalDocuments.privacy.title} (${legalDocuments.privacy.version})`}
            align="left"
            onPress={() => router.push('/legal/privacy')}
          />
          <Checkbox
            label="Li e aceito a Política de Privacidade"
            checked={privacy}
            onChange={setPrivacy}
            error={showErrors && !privacy ? 'É preciso aceitar a Política de Privacidade.' : undefined}
            testID="consent-update-privacy"
          />
        </View>
      </Card>
      {accept.isError ? <Notice tone="danger" message={errorMessage(accept.error)} /> : null}
      <Button label="Aceitar e continuar" onPress={onAccept} loading={accept.isPending} />
      <Button label="Sair" variant="ghost" onPress={() => void signOut()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 560, width: '100%', alignSelf: 'center' },
  title: { ...typography.title, color: colors.text },
  text: { ...typography.body, color: colors.textMuted },
  row: { gap: spacing.sm, paddingVertical: spacing.sm },
});
