import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { useServices } from '@/features/services';
import { vehicleKeys } from '@/features/vehicles/useVehicles';

export const odometerKeys = {
  all: (userId: string) => ['odometer', userId] as const,
  readings: (userId: string, vehicleId: string) => ['odometer', userId, 'readings', vehicleId] as const,
  corrections: (userId: string, vehicleId: string) => ['odometer', userId, 'corrections', vehicleId] as const,
};

function useUserId() {
  const { session } = useAuth();
  return session?.user.id ?? 'anon';
}

export function useReadings(vehicleId: string | undefined) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: odometerKeys.readings(userId, vehicleId ?? ''),
    queryFn: () => services!.odometer.listReadings(vehicleId!),
    enabled: !!services && !!vehicleId && userId !== 'anon',
  });
}

export function useCorrections(vehicleId: string | undefined) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: odometerKeys.corrections(userId, vehicleId ?? ''),
    queryFn: () => services!.odometer.listCorrections(vehicleId!),
    enabled: !!services && !!vehicleId && userId !== 'anon',
  });
}

/** Correção auditada: atualiza leituras, auditoria, veículo (km atual) e manutenções (km vinculado). */
export function useCorrectReading() {
  const services = useServices();
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ readingId, newValue, reason }: { readingId: string; newValue: number; reason: string }) =>
      services!.odometer.correct(readingId, newValue, reason),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: odometerKeys.all(userId) }),
        queryClient.invalidateQueries({ queryKey: vehicleKeys.all(userId) }),
        queryClient.invalidateQueries({ queryKey: ['maintenances', userId] }),
      ]),
  });
}
