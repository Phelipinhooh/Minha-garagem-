import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator } from 'react-native';

import { ReminderForm } from '@/components/reminders/ReminderForm';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useReminder, useUpdateReminder } from '@/features/reminders/useReminders';
import { useVehicles } from '@/features/vehicles/useVehicles';
import { errorMessage } from '@/services/errors';

export default function EditReminderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const reminder = useReminder(id);
  const vehicles = useVehicles();
  const update = useUpdateReminder(id);
  const r = reminder.data;

  return (
    <Screen scroll>
      {reminder.isPending || vehicles.isPending ? <ActivityIndicator /> : null}
      {reminder.isError ? <Notice tone="danger" message={errorMessage(reminder.error)} /> : null}
      {reminder.isSuccess && !r ? <Notice tone="warning" message="Lembrete não encontrado." /> : null}
      {r && vehicles.data ? (
        <ReminderForm
          mode="edit"
          vehicles={vehicles.data}
          initialCategoryName={r.categoryName}
          initialValues={{
            vehicleId: r.vehicleId,
            categoryId: r.categoryId,
            description: r.description,
            targetDate: r.targetDate ?? '',
            targetOdometer: r.targetOdometer !== null ? String(r.targetOdometer) : '',
            notes: r.notes ?? '',
            notificationEnabled: r.notificationEnabled,
          }}
          submitLabel="Salvar alterações"
          submitting={update.isPending}
          submitError={update.isError ? errorMessage(update.error) : null}
          onSubmit={(input) => update.mutate(input, { onSuccess: () => router.back() })}
        />
      ) : null}
    </Screen>
  );
}
