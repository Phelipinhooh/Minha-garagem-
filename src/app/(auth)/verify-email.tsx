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
import { useServices } from '@/features/services';
import { verifyEmailSchema, type VerifyEmailInput } from '@/schemas/auth';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

/** Confirmação de e-mail por código de 6 dígitos (D3), quando o Auth exigir. */
export default function VerifyEmailScreen() {
  const services = useServices();
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const [feedback, setFeedback] = useState<{ tone: 'danger' | 'success'; message: string } | null>(null);
  const [resending, setResending] = useState(false);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<VerifyEmailInput>({ resolver: zodResolver(verifyEmailSchema), defaultValues: { code: '' } });

  const onSubmit = handleSubmit(async ({ code }) => {
    setFeedback(null);
    try {
      await services!.auth.verifySignupOtp(email, code);
      // Autenticado: as guardas levam à Garagem.
    } catch (error) {
      setFeedback({ tone: 'danger', message: errorMessage(error) });
    }
  });

  const resend = async () => {
    setResending(true);
    setFeedback(null);
    try {
      await services!.auth.resendSignupOtp(email);
      setFeedback({ tone: 'success', message: 'Enviamos um novo código. Confira também a caixa de spam.' });
    } catch (error) {
      setFeedback({ tone: 'danger', message: errorMessage(error) });
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen variant="brand" scroll contentStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        Confirme seu e-mail
      </Text>
      <Text style={styles.text}>Enviamos um código de 6 dígitos para {email || 'o seu e-mail'}.</Text>
      <View style={styles.form}>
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
          testID="verify-code"
        />
        {feedback ? <Notice tone={feedback.tone} message={feedback.message} /> : null}
        <Button label="Confirmar" onPress={onSubmit} loading={isSubmitting} />
        <Button label="Reenviar código" variant="secondary" onPress={resend} loading={resending} />
        <TextLink label="Voltar para o login" onDark onPress={() => router.replace('/login')} />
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
