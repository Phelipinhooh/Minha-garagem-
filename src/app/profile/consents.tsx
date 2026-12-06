import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { consentLabels, isMarketingAccepted, type ConsentType } from '@/domain/consents';
import { formatDateTimeBR } from '@/domain/dates';
import { useConsentHistory, useCurrentConsents, useSetMarketing } from '@/features/consents/useConsents';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

/** Consentimentos (LGPD): estado atual, histórico e marketing opcional e revogável. */
export default function ConsentsScreen() {
  const current = useCurrentConsents();
  const history = useConsentHistory();
  const setMarketing = useSetMarketing();

  if (current.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }
  if (current.isError) {
    return (
      <Screen scroll>
        <Notice tone="danger" message={errorMessage(current.error)} />
        <Button label="Tentar de novo" variant="secondary" onPress={() => void current.refetch()} />
      </Screen>
    );
  }

  const byType = (type: ConsentType) => current.data.find((c) => c.consent_type === type);
  const marketing = isMarketingAccepted(current.data);
  const describe = (type: ConsentType) => {
    const c = byType(type);
    if (!c) return 'Sem registro';
    const when = formatDateTimeBR(c.created_at);
    return c.accepted ? `Aceito (${c.document_version}) em ${when}` : `Não aceito (${c.document_version}) em ${when}`;
  };

  return (
    <Screen scroll contentStyle={styles.content}>
      <Card title="Documentos obrigatórios">
        <ListRow
          icon="document-text-outline"
          title={consentLabels.terms_of_use}
          subtitle={describe('terms_of_use')}
          onPress={() => router.push('/legal/terms')}
        />
        <ListRow
          icon="lock-closed-outline"
          title={consentLabels.privacy_policy}
          subtitle={describe('privacy_policy')}
          onPress={() => router.push('/legal/privacy')}
        />
        <Text style={styles.hint}>
          O aceite dos Termos e da Política é necessário para usar o app. Para encerrar o uso, peça a exclusão da conta em
          “Meus dados e privacidade”.
        </Text>
      </Card>

      <Card title="Opcional">
        <ListRow
          icon="megaphone-outline"
          title={consentLabels.marketing}
          subtitle={describe('marketing')}
          right={
            <Switch
              testID="consents-marketing"
              accessibilityLabel={consentLabels.marketing}
              value={marketing}
              disabled={setMarketing.isPending}
              onValueChange={(value) => setMarketing.mutate(value)}
              trackColor={{ true: colors.primary }}
            />
          }
        />
        <Text style={styles.hint}>Você pode aceitar ou revogar quando quiser. Isso não muda o uso do app.</Text>
        {setMarketing.isError ? <Notice tone="danger" message={errorMessage(setMarketing.error)} /> : null}
      </Card>

      <Card title="Histórico">
        {history.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        {history.isError ? <Notice tone="danger" message={errorMessage(history.error)} /> : null}
        {history.data?.map((record, index) => (
          <View key={record.id ?? index} style={styles.historyItem}>
            <Text style={styles.historyTitle}>
              {consentLabels[record.consent_type]} ({record.document_version}): {record.accepted ? 'aceito' : 'não aceito'}
            </Text>
            <Text style={styles.hint}>{formatDateTimeBR(record.created_at)}</Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 720, width: '100%', alignSelf: 'center' },
  hint: { ...typography.caption, color: colors.textMuted },
  historyItem: { gap: 2, paddingVertical: spacing.xs },
  historyTitle: { ...typography.body, color: colors.text },
});
