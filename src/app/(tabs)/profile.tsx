import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { appEnv, isProduction } from '@/config/env';
import { useAuth } from '@/features/auth/AuthProvider';
import { colors, radius, spacing, typography } from '@/theme';

export default function ProfileScreen() {
  const { session, previewMode, signOut } = useAuth();
  const email = session?.user.email ?? (previewMode ? 'Pré-visualização (sem conta)' : '');

  return (
    <Screen scroll>
      <View style={styles.card}>
        <Text style={styles.label}>Conta</Text>
        <Text style={styles.value}>{email}</Text>
      </View>

      {!isProduction ? (
        <View style={styles.card}>
          <Text style={styles.label}>Ferramentas de desenvolvimento ({appEnv})</Text>
          <Button
            label="Testar leitura de nota (OCR)"
            variant="secondary"
            onPress={() => router.push('/dev/ocr-spike')}
          />
        </View>
      ) : null}

      <Button label="Sair" variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  label: { ...typography.caption, color: colors.textMuted },
  value: { ...typography.bodyStrong, color: colors.text },
});
