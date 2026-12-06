import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { VehicleForm } from '@/components/vehicles/VehicleForm';
import { useUpdateVehicle, useVehicle, useVehiclePhotoUrls } from '@/features/vehicles/useVehicles';
import { vehicleToFormValues } from '@/schemas/vehicle';
import { errorMessage } from '@/services/errors';
import { colors } from '@/theme';

/** Editar veículo (seção 8.6). A quilometragem tem fluxo próprio. */
export default function EditVehicleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicle = useVehicle(id);
  const photos = useVehiclePhotoUrls([vehicle.data?.photoPath]);
  const update = useUpdateVehicle(id);
  const [photoFailed, setPhotoFailed] = useState(false);
  const initialValues = useMemo(() => (vehicle.data ? vehicleToFormValues(vehicle.data) : null), [vehicle.data]);

  if (vehicle.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }
  if (vehicle.isError || !vehicle.data || !initialValues) {
    return (
      <Screen>
        <Notice tone="danger" message={vehicle.isError ? errorMessage(vehicle.error) : 'Veículo não encontrado.'} />
      </Screen>
    );
  }

  const v = vehicle.data;
  return (
    <Screen scroll>
      {photoFailed ? (
        <Notice tone="warning" message="Os dados foram salvos, mas não foi possível salvar a foto. Tente escolher a foto de novo." />
      ) : null}
      <VehicleForm
        mode="edit"
        initialValues={initialValues}
        initialNames={{ brand: v.brandName, model: v.modelName }}
        initialPhoto={v.photoPath ? { uri: photos.data?.[v.photoPath], cacheKey: v.photoPath } : null}
        submitLabel="Salvar alterações"
        submitting={update.isPending}
        submitError={update.isError ? errorMessage(update.error) : null}
        onSubmit={({ input, photo }) =>
          update.mutate(
            { input, photo, previousPhotoPath: v.photoPath },
            {
              onSuccess: (result) => {
                if (result.photoFailed) setPhotoFailed(true);
                else if (router.canGoBack()) router.back();
                else router.replace({ pathname: '/vehicles/[id]', params: { id } });
              },
            },
          )
        }
      />
    </Screen>
  );
}
