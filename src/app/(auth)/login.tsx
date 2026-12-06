import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { FormTextField } from '@/components/forms/FormTextField';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextLink } from '@/components/ui/TextLink';
import { useAuth } from '@/features/auth/AuthProvider';
import { useServices } from '@/features/services';
import { loginSchema, type LoginInput } from '@/schemas/auth';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

export default function LoginScreen() {
  const services = useServices();
  const { canUsePreview, enterPreview } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setSubmitError(null);
    try {
      await services!.auth.signIn(email, password);
      // A navegação para a Garagem acontece pelas guardas do layout.
    } catch (error) {
      const message = errorMessage(error);
      if ((error as { code?: string }).code === 'email_not_confirmed') {
        router.push({ pathname: '/verify-email', params: { email } });
      }
      setSubmitError(message);
    }
  });

  return (
    <Screen variant="brand" scroll contentStyle={styles.content}>
      <View style={styles.header}>
        <BrandMark />
        <Text style={styles.tagline}>Seu assistente para cuidar dos seus veículos.</Text>
      </View>

      {services ? (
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
            testID="login-email"
          />
          <FormTextField
            control={control}
            name="password"
            label="Senha"
            onDark
            secureTextEntry
            autoComplete="current-password"
            onSubmitEditing={() => void onSubmit()}
            testID="login-password"
          />
          {submitError ? <Notice tone="danger" message={submitError} /> : null}
          <Button label="Entrar" onPress={onSubmit} loading={isSubmitting} />
          <TextLink label="Esqueci minha senha" onDark onPress={() => router.push('/forgot-password')} />
          <View style={styles.signup}>
            <Text style={styles.tagline}>Ainda não tem conta?</Text>
            <Button label="Criar conta" variant="secondary" onPress={() => router.push('/signup')} />
          </View>
        </View>
      ) : (
        <View style={styles.form}>
          <Notice
            tone="warning"
            title="Ambiente de desenvolvimento"
            message="O servidor (Supabase) não está configurado neste build. Configure o .env para entrar ou criar conta."
          />
          {canUsePreview ? <Button label="Explorar a navegação (pré-visualização)" onPress={enterPreview} /> : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' },
  header: { alignItems: 'center', gap: spacing.md, marginBottom: spacing.xl },
  tagline: { ...typography.body, color: colors.textOnBrandMuted, textAlign: 'center' },
  form: { gap: spacing.lg },
  signup: { gap: spacing.sm, marginTop: spacing.md },
});
