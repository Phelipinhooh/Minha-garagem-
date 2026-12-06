import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator } from 'react-native';

import { MaintenanceForm } from '@/components/maintenance/MaintenanceForm';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useMaintenance, useUpdateMaintenance } from '@/features/maintenance/useMaintenances';
import { useVehicle } from '@/features/vehicles/useVehicles';
import { maintenanceToFormValues } from '@/schemas/maintenance';
import { errorMessage } from '@/services/errors';
import type { Maintenance } from '@/services/maintenance/maintenanceService';
import { colors } from '@/theme';

/** Editar manutenção. Data e km passam pela RPC que preserva a ordem do hodômetro. */
export default function EditMaintenanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const maintenance = useMaintenance(id);
  const vehicle = useVehicle(maintenance.data?.vehicleId);

  if (maintenance.isPending || (maintenance.data && vehicle.isPending)) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }
  if (maintenance.isError || !maintenance.data || !vehicle.data) {
    return (
      <Screen>
        <Notice tone="danger" message={maintenance.isError ? errorMessage(maintenance.error) : 'Manutenção não encontrada.'} />
      </Screen>
    );
  }
  return <EditForm maintenance={maintenance.data} vehicleTypeId={vehicle.data.vehicleTypeId} />;
}

function EditForm({ maintenance, vehicleTypeId }: { maintenance: Maintenance; vehicleTypeId: string }) {
  const update = useUpdateMaintenance(maintenance);
  const initialValues = useMemo(() => maintenanceToFormValues(maintenance), [maintenance]);
  return (
    <Screen scroll>
      <MaintenanceForm
        mode="edit"
        vehicleTypeId={vehicleTypeId}
        initialValues={initialValues}
        initialCategoryName={maintenance.categoryName}
        submitLabel="Salvar alterações"
        submitting={update.isPending}
        submitError={update.isError ? errorMessage(update.error) : null}
        onSubmit={({ input }) =>
          update.mutate(
            { input },
            {
              onSuccess: () => {
                if (router.canGoBack()) router.back();
                else router.replace({ pathname: '/maintenances/[id]', params: { id: maintenance.id } });
              },
            },
          )
        }
      />
    </Screen>
  );
}
