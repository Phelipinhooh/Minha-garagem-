import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { MaintenanceForm } from '@/components/maintenance/MaintenanceForm';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { todayISO } from '@/domain/dates';
import { vehicleTitle } from '@/domain/vehicle';
import { useCreateMaintenance, useOdometerContext } from '@/features/maintenance/useMaintenances';
import { useVehicle } from '@/features/vehicles/useVehicles';
import { emptyMaintenanceForm } from '@/schemas/maintenance';
import { errorMessage } from '@/services/errors';
import { colors } from '@/theme';

/** Registrar manutenção (seção 10): manual ou assistida pelo OCR da nota. */
export default function NewMaintenanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicle = useVehicle(id);
  const odometer = useOdometerContext(id);
  const create = useCreateMaintenance(id);
  // Mesmo id em reenvios: toque duplo ou nova tentativa não duplicam o registro.
  const [clientRequestId] = useState(() => Crypto.randomUUID());
  const [initialValues] = useState(() => emptyMaintenanceForm(todayISO()));

  if (vehicle.isPending || odometer.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }
  if (vehicle.isError || !vehicle.data) {
    return (
      <Screen>
        <Notice tone="danger" message={vehicle.isError ? errorMessage(vehicle.error) : 'Veículo não encontrado.'} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: `Manutenção · ${vehicleTitle(vehicle.data)}` }} />
      <MaintenanceForm
        mode="create"
        vehicleTypeId={vehicle.data.vehicleTypeId}
        initialValues={initialValues}
        odometerContext={odometer.data ?? { lastOdometer: vehicle.data.currentOdometer, lastReadingDate: todayISO() }}
        submitLabel="Salvar manutenção"
        submitting={create.isPending}
        submitError={create.isError ? errorMessage(create.error) : null}
        onSubmit={({ input, invoice, ocr }) =>
          create.mutate(
            { input, clientRequestId, invoice, ocr },
            {
              onSuccess: ({ id: maintenanceId, invoiceFailed }) =>
                router.replace({
                  pathname: '/maintenances/[id]',
                  params: { id: maintenanceId, saved: '1', ...(invoiceFailed ? { invoiceFailed: '1' } : {}) },
                }),
            },
          )
        }
      />
    </Screen>
  );
}
