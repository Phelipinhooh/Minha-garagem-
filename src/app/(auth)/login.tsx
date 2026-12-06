import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { TextField } from '@/components/forms/TextField';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { isSupabaseConfigured } from '@/config/env';
import { useAuth } from '@/features/auth/AuthProvider';
import { loginSchema, type LoginInput } from '@/schemas/auth';
import { getSupabase } from '@/services/supabase/client';
import { colors, spacing, typography } from '@/theme';

export default function LoginScreen() {
  const { canUsePreview, enterPreview } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setSubmitError(null);
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setSubmitError(
        error.message.toLowerCase().includes('invalid')
          ? 'E-mail ou senha incorretos.'
          : 'Não foi possível entrar agora. Verifique sua conexão e tente novamente.',
      );
    }
  });

  return (
    <Screen variant="brand" scroll contentStyle={styles.content}>
      <View style={styles.header}>
        <BrandMark />
        <Text style={styles.tagline}>Seu assistente para cuidar dos seus veículos.</Text>
      </View>

      {isSupabaseConfigured ? (
        <View style={styles.form}>
          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextField
                label="E-mail"
                onDark
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                inputMode="email"
                error={errors.email?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextField
                label="Senha"
                onDark
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                secureTextEntry
                autoComplete="password"
                error={errors.password?.message}
              />
            )}
          />
          {submitError ? <Notice tone="danger" message={submitError} /> : null}
          <Button label="Entrar" onPress={onSubmit} loading={isSubmitting} />
        </View>
      ) : (
        <View style={styles.form}>
          <Notice
            tone="warning"
            title="Ambiente de desenvolvimento"
            message="O backend (Supabase) ainda não está configurado neste build. Cadastro e login chegam na Etapa 3."
          />
          {canUsePreview ? (
            <Button label="Explorar a navegação (pré-visualização)" onPress={enterPreview} />
          ) : null}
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
});
