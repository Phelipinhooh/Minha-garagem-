import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { FormCheckbox } from '@/components/forms/FormCheckbox';
import { FormTextField } from '@/components/forms/FormTextField';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextLink } from '@/components/ui/TextLink';
import { useServices } from '@/features/services';
import { signupSchema, type SignupInput } from '@/schemas/auth';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

export default function SignupScreen() {
  const services = useServices();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      // Aceites nunca vêm marcados: o usuário escolhe.
      acceptTerms: false,
      acceptPrivacy: false,
      acceptMarketing: false,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    if (!services) return;
    try {
      const result = await services.auth.signUp(values);
      if (result.status === 'confirmEmail') {
        router.replace({ pathname: '/verify-email', params: { email: result.email } });
      }
      // signedIn: as guardas levam à Garagem.
    } catch (error) {
      setSubmitError(errorMessage(error));
    }
  });

  return (
    <Screen variant="brand" scroll contentStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        Criar conta
      </Text>
      <View style={styles.form}>
        <FormTextField control={control} name="fullName" label="Nome completo" onDark autoComplete="name" testID="signup-name" />
        <FormTextField
          control={control}
          name="email"
          label="E-mail"
          onDark
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
          testID="signup-email"
        />
        <FormTextField
          control={control}
          name="password"
          label="Senha (mínimo de 8 caracteres)"
          onDark
          secureTextEntry
          autoComplete="new-password"
          testID="signup-password"
        />
        <FormTextField
          control={control}
          name="confirmPassword"
          label="Confirme a senha"
          onDark
          secureTextEntry
          autoComplete="new-password"
          testID="signup-confirm"
        />

        <View style={styles.consents}>
          <FormCheckbox control={control} name="acceptTerms" label="Li e aceito os Termos de Uso" onDark testID="signup-terms" />
          <TextLink label="Ler os Termos de Uso" onDark align="left" onPress={() => router.push('/legal/terms')} />
          <FormCheckbox
            control={control}
            name="acceptPrivacy"
            label="Li e aceito a Política de Privacidade"
            onDark
            testID="signup-privacy"
          />
          <TextLink label="Ler a Política de Privacidade" onDark align="left" onPress={() => router.push('/legal/privacy')} />
          <FormCheckbox
            control={control}
            name="acceptMarketing"
            label="Quero receber novidades e ofertas por e-mail (opcional)"
            onDark
            testID="signup-marketing"
          />
          <Text style={styles.hint}>O uso do app não depende deste item. Você pode mudar quando quiser no perfil.</Text>
        </View>

        {submitError ? <Notice tone="danger" message={submitError} /> : null}
        <Button label="Criar conta" onPress={onSubmit} loading={isSubmitting} />
        <TextLink label="Já tenho conta" onDark onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { ...typography.title, color: colors.textOnBrand, marginTop: spacing.lg },
  form: { gap: spacing.lg },
  consents: { gap: spacing.xs },
  hint: { ...typography.caption, color: colors.textOnBrandMuted, marginLeft: 26 + spacing.md },
});
