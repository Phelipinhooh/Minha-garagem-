import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ReminderRow } from '@/components/reminders/ReminderRow';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextLink } from '@/components/ui/TextLink';
import { todayISO } from '@/domain/dates';
import { compareReminders, reminderState } from '@/domain/reminders';
import { vehicleTitle } from '@/domain/vehicle';
import { useCompleteReminder, useDeleteReminder, useReminders, useReopenReminder } from '@/features/reminders/useReminders';
import { useReminderNotifications } from '@/features/reminders/useReminderNotifications';
import { useVehicles } from '@/features/vehicles/useVehicles';
import { errorMessage } from '@/services/errors';
import type { Reminder } from '@/services/reminders/reminderService';
import { colors, spacing, typography } from '@/theme';

/**
 * Lembretes (seção 12.2): sempre visíveis dentro do app, com destaque para os
 * vencidos e próximos. As notificações locais existem só no app Android; na
 * web (PWA do iPhone) esta tela é o canal.
 */
export default function RemindersScreen() {
  const { veiculo } = useLocalSearchParams<{ veiculo?: string }>();
  const vehicles = useVehicles();
  const reminders = useReminders(veiculo || undefined);
  const complete = useCompleteReminder();
  const reopen = useReopenReminder();
  const remove = useDeleteReminder();
  const notifications = useReminderNotifications();
  const [toDelete, setToDelete] = useState<Reminder | null>(null);

  const today = todayISO();
  const km = useMemo(() => new Map((vehicles.data ?? []).map((v) => [v.id, v.currentOdometer])), [vehicles.data]);
  const names = useMemo(() => new Map((vehicles.data ?? []).map((v) => [v.id, vehicleTitle(v)])), [vehicles.data]);
  const contextOf = (r: Reminder) => ({ today, currentOdometer: km.get(r.vehicleId) ?? 0 });
  const sorted = useMemo(
    () => [...(reminders.data ?? [])].sort((a, b) => compareReminders(a, b, contextOf(a))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reminders.data, km, today],
  );
  // Na pré-visualização (sem Supabase) a consulta fica desligada: não é carregamento.
  const loading = reminders.isFetching && !reminders.data;
  const alerts = sorted.filter((r) => ['overdue', 'soon'].includes(reminderState(r, contextOf(r)))).length;
  const hasVehicles = (vehicles.data ?? []).length > 0;
  const newHref = veiculo ? { pathname: '/reminders/new' as const, params: { veiculo } } : ('/reminders/new' as const);

  return (
    <Screen
      scroll
      refreshControl={
        <RefreshControl refreshing={reminders.isRefetching} onRefresh={() => void Promise.all([reminders.refetch(), vehicles.refetch()])} />
      }
    >
      {!notifications.supported ? (
        <Notice
          tone="info"
          title="Lembretes na versão web"
          message="No iPhone (app pela Tela de Início) não enviamos notificações nesta fase. Seus lembretes ficam sempre visíveis aqui, com destaque para os próximos e vencidos."
        />
      ) : null}
      {notifications.supported && notifications.permission === 'undetermined' && (reminders.data ?? []).length > 0 ? (
        <Notice
          tone="info"
          title="Receber avisos?"
          message="Podemos avisar neste aparelho quando uma manutenção estiver chegando ou vencida. Você pode desligar quando quiser, no Perfil."
        />
      ) : null}
      {notifications.supported && notifications.permission === 'undetermined' && (reminders.data ?? []).length > 0 ? (
        <Button label="Ativar avisos" variant="secondary" onPress={() => void notifications.requestPermission()} testID="reminders-enable-notifications" />
      ) : null}
      {notifications.supported && notifications.permission === 'denied' ? (
        <Notice tone="warning" message="Os avisos estão bloqueados neste aparelho. Seus lembretes continuam aqui; para receber avisos, libere as notificações nas configurações do Android." />
      ) : null}

      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {reminders.isError ? <Notice tone="danger" message={errorMessage(reminders.error)} /> : null}
      {veiculo ? (
        <View style={styles.filter}>
          <Text style={styles.filterText}>Mostrando só o veículo selecionado.</Text>
          <TextLink label="Ver todos" onPress={() => router.setParams({ veiculo: '' })} align="left" testID="reminders-clear-filter" />
        </View>
      ) : null}

      {!loading && !reminders.isError && sorted.length === 0 ? (
        <EmptyState
          icon="alarm-outline"
          title="Nenhum lembrete ainda"
          message="Programe sua próxima manutenção por data ou quilometragem e acompanhe tudo por aqui."
        />
      ) : null}
      {sorted.length > 0 ? (
        <Text style={styles.count} testID="reminders-count" accessibilityLiveRegion="polite">
          {sorted.length === 1 ? '1 lembrete' : `${sorted.length} lembretes`}
          {alerts > 0 ? ` · ${alerts} ${alerts === 1 ? 'pede atenção' : 'pedem atenção'}` : ''}
        </Text>
      ) : null}
      {sorted.map((r) => (
        <ReminderRow
          key={r.id}
          reminder={r}
          vehicleName={names.get(r.vehicleId) ?? 'Veículo'}
          context={contextOf(r)}
          onComplete={() => complete.mutate(r.id)}
          onReopen={() => reopen.mutate(r.id)}
          onEdit={() => router.push({ pathname: '/reminders/[id]/edit', params: { id: r.id } })}
          onDelete={() => {
            remove.reset();
            setToDelete(r);
          }}
        />
      ))}
      {complete.isError ? <Notice tone="danger" message={errorMessage(complete.error)} /> : null}
      {reopen.isError ? <Notice tone="danger" message={errorMessage(reopen.error)} /> : null}

      {hasVehicles ? (
        <Button label="+ Novo lembrete" onPress={() => router.push(newHref)} testID="reminders-new" />
      ) : vehicles.isSuccess ? (
        <Notice tone="info" message="Cadastre um veículo na Garagem para criar lembretes." />
      ) : null}

      <ConfirmDialog
        visible={!!toDelete}
        title="Excluir lembrete?"
        message={`“${toDelete?.description ?? ''}” será removido e os avisos dele serão cancelados.`}
        confirmLabel="Excluir lembrete"
        destructive
        loading={remove.isPending}
        error={remove.isError ? errorMessage(remove.error) : null}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && remove.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  count: { ...typography.caption, color: colors.textMuted },
  filter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  filterText: { ...typography.caption, color: colors.textMuted, flex: 1 },
});
