import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { useServices } from '@/features/services';
import type { ImageBytes } from '@/services/image/readImageBytes';
import type { Vehicle, VehicleInput } from '@/services/vehicles/vehicleService';

const CATALOG_STALE = 24 * 60 * 60 * 1000; // catálogo versionado: muda raramente
const SIGNED_URL_STALE = 50 * 60 * 1000; // URLs assinadas valem 60 min

export const vehicleKeys = {
  all: (userId: string) => ['vehicles', userId] as const,
  list: (userId: string) => ['vehicles', userId, 'list'] as const,
  detail: (userId: string, id: string) => ['vehicles', userId, 'detail', id] as const,
  dependents: (userId: string, id: string) => ['vehicles', userId, 'dependents', id] as const,
  photos: (userId: string, paths: string[]) => ['vehicles', userId, 'photos', ...paths] as const,
};

function useUserId() {
  const { session } = useAuth();
  return session?.user.id;
}

export function useCatalogTypes() {
  const services = useServices();
  return useQuery({ queryKey: ['catalog', 'types'], queryFn: () => services!.catalog.types(), enabled: !!services, staleTime: CATALOG_STALE });
}

export function useCatalogBrands(vehicleTypeId: string | null | undefined) {
  const services = useServices();
  return useQuery({
    queryKey: ['catalog', 'brands', vehicleTypeId],
    queryFn: () => services!.catalog.brands(vehicleTypeId!),
    enabled: !!services && !!vehicleTypeId,
    staleTime: CATALOG_STALE,
  });
}

export function useCatalogModels(brandId: string | null | undefined) {
  const services = useServices();
  return useQuery({
    queryKey: ['catalog', 'models', brandId],
    queryFn: () => services!.catalog.models(brandId!),
    enabled: !!services && !!brandId,
    staleTime: CATALOG_STALE,
  });
}

export function useVehicles() {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: vehicleKeys.list(userId ?? 'anon'),
    queryFn: () => services!.vehicles.list(),
    enabled: !!services && !!userId,
  });
}

export function useVehicle(id: string | undefined) {
  const services = useServices();
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: vehicleKeys.detail(userId ?? 'anon', id ?? ''),
    queryFn: () => services!.vehicles.get(id!),
    enabled: !!services && !!userId && !!id,
    // Abre na hora com o que a lista já carregou.
    initialData: () =>
      queryClient.getQueryData<Vehicle[]>(vehicleKeys.list(userId ?? 'anon'))?.find((v) => v.id === id),
  });
}

export function useVehicleDependents(id: string | undefined, enabled = true) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: vehicleKeys.dependents(userId ?? 'anon', id ?? ''),
    queryFn: () => services!.vehicles.dependents(id!),
    enabled: enabled && !!services && !!userId && !!id,
  });
}

/** URLs assinadas das fotos, em lote e em cache por menos tempo que a validade. */
export function useVehiclePhotoUrls(paths: (string | null | undefined)[]) {
  const services = useServices();
  const userId = useUserId();
  const unique = [...new Set(paths.filter((p): p is string => !!p))].sort();
  return useQuery({
    queryKey: vehicleKeys.photos(userId ?? 'anon', unique),
    queryFn: () => services!.vehiclePhotos.signedUrls(unique),
    enabled: !!services && !!userId && unique.length > 0,
    staleTime: SIGNED_URL_STALE,
    gcTime: SIGNED_URL_STALE,
  });
}

function useInvalidateVehicles() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return () => queryClient.invalidateQueries({ queryKey: vehicleKeys.all(userId ?? 'anon') });
}

export interface SaveVehicleArgs {
  input: VehicleInput;
  odometer?: number;
  clientRequestId?: string;
  /** Nova foto já comprimida; null remove; undefined mantém. */
  photo?: ImageBytes | null;
  previousPhotoPath?: string | null;
}

export interface SaveVehicleResult {
  id: string;
  /** A foto não foi salva, mas o veículo sim. */
  photoFailed: boolean;
}

/** Cadastro: RPC primeiro; a foto vem depois e não desfaz o cadastro se falhar. */
export function useCreateVehicle() {
  const services = useServices();
  const invalidate = useInvalidateVehicles();
  return useMutation({
    mutationFn: async ({ input, odometer, clientRequestId, photo }: SaveVehicleArgs): Promise<SaveVehicleResult> => {
      const id = await services!.vehicles.create(input, odometer ?? 0, clientRequestId!);
      let photoFailed = false;
      if (photo) {
        try {
          await services!.vehiclePhotos.replace(id, photo, null);
        } catch {
          photoFailed = true;
        }
      }
      return { id, photoFailed };
    },
    onSettled: invalidate,
  });
}

export function useUpdateVehicle(id: string) {
  const services = useServices();
  const invalidate = useInvalidateVehicles();
  return useMutation({
    mutationFn: async ({ input, photo, previousPhotoPath }: SaveVehicleArgs): Promise<SaveVehicleResult> => {
      await services!.vehicles.update(id, input);
      let photoFailed = false;
      try {
        if (photo) await services!.vehiclePhotos.replace(id, photo, previousPhotoPath ?? null);
        else if (photo === null && previousPhotoPath) await services!.vehiclePhotos.remove(id, previousPhotoPath);
      } catch {
        photoFailed = true;
      }
      return { id, photoFailed };
    },
    onSettled: invalidate,
  });
}

export function useUpdateOdometer(id: string) {
  const services = useServices();
  const invalidate = useInvalidateVehicles();
  return useMutation({
    mutationFn: (odometer: number) => services!.vehicles.updateOdometer(id, odometer),
    onSuccess: invalidate,
  });
}

export function useDeleteVehicle(id: string) {
  const services = useServices();
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: () => services!.vehicles.remove(id),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: vehicleKeys.detail(userId ?? 'anon', id) });
      await queryClient.invalidateQueries({ queryKey: vehicleKeys.list(userId ?? 'anon') });
    },
  });
}
