import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';

import { Screen } from '@/components/ui/Screen';
import { VehicleForm } from '@/components/vehicles/VehicleForm';
import { useCreateVehicle } from '@/features/vehicles/useVehicles';
import { emptyVehicleForm } from '@/schemas/vehicle';
import { errorMessage } from '@/services/errors';

/** Adicionar veículo (seção 8.2). */
export default function NewVehicleScreen() {
  // Mesmo id em reenvios: toque duplo ou nova tentativa não duplicam o veículo.
  const [clientRequestId] = useState(() => Crypto.randomUUID());
  const create = useCreateVehicle();

  return (
    <Screen scroll>
      <VehicleForm
        mode="create"
        initialValues={emptyVehicleForm}
        submitLabel="Salvar veículo"
        submitting={create.isPending}
        submitError={create.isError ? errorMessage(create.error) : null}
        onSubmit={({ input, odometer, photo }) =>
          create.mutate(
            { input, odometer, clientRequestId, photo: photo ?? undefined },
            {
              onSuccess: ({ id, photoFailed }) =>
                router.replace({ pathname: '/vehicles/[id]', params: { id, ...(photoFailed ? { photoFailed: '1' } : {}) } }),
            },
          )
        }
      />
    </Screen>
  );
}
