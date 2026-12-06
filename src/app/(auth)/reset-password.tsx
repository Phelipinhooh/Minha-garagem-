import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { FormTextField } from '@/components/forms/FormTextField';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextLink } from '@/components/ui/TextLink';
import { useAuth } from '@/features/auth/AuthProvider';
import { useServices } from '@/features/services';
import { resetPasswordSchema, type ResetPasswordInput } from '@/schemas/auth';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

/** Recuperação de senha, passo 2: código + nova senha. Termina já autenticado. */
export default function ResetPasswordScreen() {
  const services = useServices();
  const { setRecoveryInProgress } = useAuth();
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { email, code: '', password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    // O código autentica antes de a senha ser gravada: segura o usuário aqui até concluir.
    setRecoveryInProgress(true);
    try {
      await services!.auth.resetPasswordWithOtp(values.email, values.code, values.password);
    } catch (error) {
      setSubmitError(errorMessage(error));
      await services!.auth.signOut().catch(() => undefined);
    } finally {
      setRecoveryInProgress(false); // com sucesso, as guardas levam à Garagem
    }
  });

  return (
    <Screen variant="brand" scroll contentStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        Nova senha
      </Text>
      <Text style={styles.text}>
        Se houver uma conta com este e-mail, enviamos um código de 6 dígitos. Confira também a caixa de spam.
      </Text>
      <View style={styles.form}>
        <FormTextField
          control={control}
          name="email"
          label="E-mail"
          onDark
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
          testID="reset-email"
        />
        <FormTextField
          control={control}
          name="code"
          label="Código"
          onDark
          keyboardType="number-pad"
          inputMode="numeric"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          testID="reset-code"
        />
        <FormTextField
          control={control}
          name="password"
          label="Nova senha (mínimo de 8 caracteres)"
          onDark
          secureTextEntry
          autoComplete="new-password"
          testID="reset-password"
        />
        <FormTextField
          control={control}
          name="confirmPassword"
          label="Confirme a nova senha"
          onDark
          secureTextEntry
          autoComplete="new-password"
          testID="reset-confirm"
        />
        {submitError ? <Notice tone="danger" message={submitError} /> : null}
        <Button label="Salvar nova senha" onPress={onSubmit} loading={isSubmitting} />
        <TextLink label="Pedir outro código" onDark onPress={() => router.replace('/forgot-password')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { ...typography.title, color: colors.textOnBrand },
  text: { ...typography.body, color: colors.textOnBrandMuted },
  form: { gap: spacing.lg },
});
