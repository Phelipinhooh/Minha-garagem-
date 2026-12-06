import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { FormTextField } from '@/components/forms/FormTextField';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useServices } from '@/features/services';
import { changePasswordSchema, type ChangePasswordInput } from '@/schemas/auth';
import { errorMessage } from '@/services/errors';
import { spacing } from '@/theme';

/** Alterar senha: confirma a senha atual antes de gravar a nova. */
export default function ChangePasswordScreen() {
  const services = useServices();
  const [result, setResult] = useState<{ tone: 'danger' | 'success'; message: string } | null>(null);
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    try {
      await services!.auth.changePassword(values.currentPassword, values.password);
      reset();
      setResult({ tone: 'success', message: 'Senha alterada.' });
    } catch (error) {
      setResult({ tone: 'danger', message: errorMessage(error) });
    }
  });

  return (
    <Screen scroll contentStyle={styles.content}>
      <View style={styles.form}>
        <FormTextField
          control={control}
          name="currentPassword"
          label="Senha atual"
          secureTextEntry
          autoComplete="current-password"
          testID="change-current"
        />
        <FormTextField
          control={control}
          name="password"
          label="Nova senha (mínimo de 8 caracteres)"
          secureTextEntry
          autoComplete="new-password"
          testID="change-password"
        />
        <FormTextField
          control={control}
          name="confirmPassword"
          label="Confirme a nova senha"
          secureTextEntry
          autoComplete="new-password"
          testID="change-confirm"
        />
        {result ? <Notice tone={result.tone} message={result.message} /> : null}
        <Button label="Alterar senha" onPress={onSubmit} loading={isSubmitting} />
        <Button label="Voltar" variant="ghost" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 560, width: '100%', alignSelf: 'center' },
  form: { gap: spacing.lg },
});
