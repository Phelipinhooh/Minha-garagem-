import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ActivityIndicator, Platform, StyleSheet, Switch, Text, View } from 'react-native';

import { FormTextField } from '@/components/forms/FormTextField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { appEnv, isProduction } from '@/config/env';
import { formatDateBR } from '@/domain/dates';
import { useAuth } from '@/features/auth/AuthProvider';
import { useProfile, useSetNotifications, useUpdateProfileName } from '@/features/profile/useProfile';
import { profileNameSchema, type ProfileNameInput } from '@/schemas/auth';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

/** Perfil (7.7): nome, e-mail, data de cadastro, notificações, privacidade e sair. */
export default function ProfileScreen() {
  const { previewMode, signOut } = useAuth();
  if (previewMode) return <PreviewProfile onSignOut={() => void signOut()} />;
  return <AccountProfile onSignOut={() => void signOut()} />;
}

function PreviewProfile({ onSignOut }: { onSignOut(): void }) {
  return (
    <Screen scroll>
      <Notice tone="warning" message="Pré-visualização sem conta: configure o Supabase para usar o perfil." />
      <DevTools />
      <Button label="Sair" variant="secondary" onPress={onSignOut} />
    </Screen>
  );
}

function AccountProfile({ onSignOut }: { onSignOut(): void }) {
  const profile = useProfile();
  const updateName = useUpdateProfileName();
  const setNotifications = useSetNotifications();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const { control, handleSubmit, reset } = useForm<ProfileNameInput>({
    resolver: zodResolver(profileNameSchema),
    defaultValues: { fullName: '' },
  });

  useEffect(() => {
    if (profile.data) reset({ fullName: profile.data.fullName ?? '' });
  }, [profile.data, reset]);

  const onSaveName = handleSubmit(async ({ fullName }) => {
    setSaved(false);
    await updateName.mutateAsync(fullName.trim()).then(
      () => {
        setEditing(false);
        setSaved(true);
      },
      () => undefined, // erro exibido abaixo
    );
  });

  if (profile.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }
  if (profile.isError) {
    return (
      <Screen scroll>
        <Notice tone="danger" message={errorMessage(profile.error)} />
        <Button label="Tentar de novo" variant="secondary" onPress={() => void profile.refetch()} />
        <Button label="Sair" variant="ghost" onPress={onSignOut} />
      </Screen>
    );
  }

  const data = profile.data;
  return (
    <Screen scroll>
      <Card title="Conta">
        {editing ? (
          <View style={styles.form}>
            <FormTextField control={control} name="fullName" label="Nome completo" autoComplete="name" testID="profile-name" />
            {updateName.isError ? <Notice tone="danger" message={errorMessage(updateName.error)} /> : null}
            <Button label="Salvar nome" onPress={onSaveName} loading={updateName.isPending} />
            <Button
              label="Cancelar"
              variant="ghost"
              onPress={() => {
                reset({ fullName: data.fullName ?? '' });
                setEditing(false);
              }}
            />
          </View>
        ) : (
          <ListRow
            icon="person-outline"
            title={data.fullName || 'Sem nome'}
            subtitle="Toque para editar o nome"
            onPress={() => {
              setSaved(false);
              setEditing(true);
            }}
          />
        )}
        {saved ? <Notice tone="success" message="Nome atualizado." /> : null}
        <ListRow icon="mail-outline" title={data.email ?? ''} subtitle="E-mail de acesso" />
        <ListRow icon="calendar-outline" title={formatDateBR(data.createdAt)} subtitle="Data de cadastro" />
      </Card>

      <Card title="Notificações">
        <ListRow
          icon="notifications-outline"
          title="Lembretes de manutenção"
          subtitle={data.notificationsEnabled ? 'Ativados' : 'Desativados'}
          right={
            <Switch
              accessibilityLabel="Notificações de lembretes"
              value={data.notificationsEnabled}
              disabled={setNotifications.isPending}
              onValueChange={(value) => setNotifications.mutate(value)}
              trackColor={{ true: colors.primary }}
            />
          }
        />
        {Platform.OS === 'web' ? (
          <Text style={styles.hint}>
            No navegador e no app instalado pelo iPhone (Tela de Início), os lembretes aparecem dentro do app, mas não
            chegam como notificação.
          </Text>
        ) : null}
        {setNotifications.isError ? <Notice tone="danger" message={errorMessage(setNotifications.error)} /> : null}
      </Card>

      <Card title="Segurança e privacidade">
        <ListRow icon="key-outline" title="Alterar senha" onPress={() => router.push('/profile/change-password')} />
        <ListRow
          icon="checkmark-done-outline"
          title="Consentimentos"
          subtitle="Termos, Privacidade e marketing"
          onPress={() => router.push('/profile/consents')}
        />
        <ListRow
          icon="shield-checkmark-outline"
          title="Meus dados e privacidade"
          subtitle="Exportar, corrigir ou excluir"
          onPress={() => router.push('/profile/privacy')}
        />
        <ListRow icon="document-text-outline" title="Termos de Uso" onPress={() => router.push('/legal/terms')} />
        <ListRow icon="lock-closed-outline" title="Política de Privacidade" onPress={() => router.push('/legal/privacy')} />
      </Card>

      <DevTools />

      <Button label="Sair" variant="secondary" onPress={onSignOut} />
    </Screen>
  );
}

function DevTools() {
  if (isProduction) return null;
  return (
    <Card title={`Ferramentas de desenvolvimento (${appEnv})`}>
      <ListRow icon="scan-outline" title="Testar leitura de nota (OCR)" onPress={() => router.push('/dev/ocr-spike')} />
    </Card>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  hint: { ...typography.caption, color: colors.textMuted },
});
