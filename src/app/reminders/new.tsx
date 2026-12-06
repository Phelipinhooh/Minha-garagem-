import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator } from 'react-native';

import { ReminderForm } from '@/components/reminders/ReminderForm';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useCreateReminder } from '@/features/reminders/useReminders';
import { useVehicles } from '@/features/vehicles/useVehicles';
import type { ReminderFormValues } from '@/schemas/reminder';
import { errorMessage } from '@/services/errors';

export default function NewReminderScreen() {
  const { veiculo } = useLocalSearchParams<{ veiculo?: string }>();
  const vehicles = useVehicles();
  const create = useCreateReminder();
  const list = useMemo(() => vehicles.data ?? [], [vehicles.data]);
  const initial = useMemo<ReminderFormValues>(
    () => ({
      vehicleId: list.find((v) => v.id === veiculo)?.id ?? (list.length === 1 ? list[0]!.id : ''),
      categoryId: '',
      description: '',
      targetDate: '',
      targetOdometer: '',
      notes: '',
      notificationEnabled: true,
    }),
    [list, veiculo],
  );

  return (
    <Screen scroll>
      {vehicles.isPending ? <ActivityIndicator /> : null}
      {vehicles.isError ? <Notice tone="danger" message={errorMessage(vehicles.error)} /> : null}
      {vehicles.isSuccess ? (
        <ReminderForm
          // recria o formulário quando o veículo pré-selecionado chega
          key={initial.vehicleId}
          mode="create"
          vehicles={list}
          initialValues={initial}
          submitLabel="Salvar lembrete"
          submitting={create.isPending}
          submitError={create.isError ? errorMessage(create.error) : null}
          onSubmit={(input) => create.mutate(input, { onSuccess: () => router.back() })}
        />
      ) : null}
    </Screen>
  );
}
