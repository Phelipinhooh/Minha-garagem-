import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { FormTextField } from '@/components/forms/FormTextField';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextLink } from '@/components/ui/TextLink';
import { useServices } from '@/features/services';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@/schemas/auth';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

/** Recuperação de senha, passo 1: pedir o código de 6 dígitos por e-mail. */
export default function ForgotPasswordScreen() {
  const services = useServices();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async ({ email }) => {
    setSubmitError(null);
    try {
      await services!.auth.requestPasswordReset(email);
      router.push({ pathname: '/reset-password', params: { email: email.trim().toLowerCase() } });
    } catch (error) {
      setSubmitError(errorMessage(error));
    }
  });

  return (
    <Screen variant="brand" scroll contentStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        Recuperar senha
      </Text>
      <Text style={styles.text}>Informe o e-mail da sua conta. Vamos enviar um código para você criar uma nova senha.</Text>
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
          testID="forgot-email"
        />
        {submitError ? <Notice tone="danger" message={submitError} /> : null}
        <Button label="Enviar código" onPress={onSubmit} loading={isSubmitting} />
        <TextLink label="Voltar para o login" onDark onPress={() => router.back()} />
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
