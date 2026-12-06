import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { type HistoryFilters, normalizeFilters } from '@/domain/history';

import { useAuth } from '@/features/auth/AuthProvider';
import { useServices } from '@/features/services';
import { vehicleKeys } from '@/features/vehicles/useVehicles';
import type { MaintenanceInput } from '@/schemas/maintenance';
import type { ImageBytes } from '@/services/image/readImageBytes';
import type { Maintenance, MaintenanceSummary } from '@/services/maintenance/maintenanceService';
import type { OcrProviderId } from '@/services/ocr/types';

const CATEGORY_STALE = 60 * 60 * 1000;
const SIGNED_URL_STALE = 50 * 60 * 1000; // URLs assinadas valem 60 min

export const maintenanceKeys = {
  all: (userId: string) => ['maintenances', userId] as const,
  // Sem filtros = prefixo de todas as variações filtradas (invalidação única).
  list: (userId: string, vehicleId: string, filters?: HistoryFilters) =>
    filters ? (['maintenances', userId, 'list', vehicleId, normalizeFilters(filters)] as const) : (['maintenances', userId, 'list', vehicleId] as const),
  detail: (userId: string, id: string) => ['maintenances', userId, 'detail', id] as const,
  odometer: (userId: string, vehicleId: string) => ['maintenances', userId, 'odometer', vehicleId] as const,
  categories: (userId: string, vehicleTypeId: string) => ['maintenance-categories', userId, vehicleTypeId] as const,
  // Fora do prefixo 'maintenances': gravar não reemite URLs (o caminho muda a cada troca de foto).
  invoiceUrl: (userId: string, path: string) => ['maintenance-invoice-url', userId, path] as const,
};

function useUserId() {
  const { session } = useAuth();
  return session?.user.id ?? 'anon';
}

export function useMaintenanceCategories(vehicleTypeId: string | undefined) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: maintenanceKeys.categories(userId, vehicleTypeId ?? ''),
    queryFn: () => services!.categories.forVehicleType(vehicleTypeId!),
    enabled: !!services && !!vehicleTypeId,
    staleTime: CATEGORY_STALE,
  });
}

export function useCreateCategory() {
  const services = useServices();
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => services!.categories.createCustom(name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['maintenance-categories', userId] }),
  });
}

/** Histórico do veículo; com filtros, mantém a lista anterior na tela enquanto busca. */
export function useMaintenances(vehicleId: string | undefined, filters: HistoryFilters = {}) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: maintenanceKeys.list(userId, vehicleId ?? '', filters),
    queryFn: () => services!.maintenances.listByVehicle(vehicleId!, filters),
    enabled: !!services && !!vehicleId && userId !== 'anon',
    // Só reaproveita a lista anterior do MESMO veículo (troca de filtro sem piscar).
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[3] === vehicleId ? previous : undefined),
  });
}

export function useMaintenance(id: string | undefined) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: maintenanceKeys.detail(userId, id ?? ''),
    queryFn: () => services!.maintenances.get(id!),
    enabled: !!services && !!id && userId !== 'anon',
  });
}

export function useOdometerContext(vehicleId: string | undefined) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: maintenanceKeys.odometer(userId, vehicleId ?? ''),
    queryFn: () => services!.maintenances.odometerContext(vehicleId!),
    enabled: !!services && !!vehicleId && userId !== 'anon',
  });
}

export function useInvoiceUrl(path: string | null | undefined) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: maintenanceKeys.invoiceUrl(userId, path ?? ''),
    queryFn: () => services!.attachments.signedUrl(path!),
    enabled: !!services && !!path,
    staleTime: SIGNED_URL_STALE,
    gcTime: SIGNED_URL_STALE,
  });
}

/** Depois de gravar: histórico, hodômetro, contagens e garagem atualizados. */
function useInvalidateAfterWrite() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.all(userId) }),
      queryClient.invalidateQueries({ queryKey: vehicleKeys.all(userId) }),
      queryClient.invalidateQueries({ queryKey: ['odometer', userId] }), // leituras do hodômetro
      queryClient.invalidateQueries({ queryKey: ['reminders', userId] }), // estado por km muda com o hodômetro
    ]);
}

export interface OcrToSave {
  provider: OcrProviderId;
  extractedData: Record<string, unknown>;
}

export interface CreateMaintenanceArgs {
  input: MaintenanceInput;
  clientRequestId: string;
  invoice?: ImageBytes | null;
  /** Campos do OCR revisados pelo usuário (sem texto bruto). */
  ocr?: OcrToSave | null;
}

export interface CreateMaintenanceOutcome {
  id: string;
  /** A manutenção foi salva, mas a foto da nota não. */
  invoiceFailed: boolean;
}

/**
 * Salvamento (seção 10.7): RPC transacional primeiro (manutenção + km +
 * hodômetro); a nota vem depois e, se falhar, não desfaz o registro.
 */
export function useCreateMaintenance(vehicleId: string) {
  const services = useServices();
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: async ({ input, clientRequestId, invoice, ocr }: CreateMaintenanceArgs): Promise<CreateMaintenanceOutcome> => {
      const created = await services!.maintenances.create(vehicleId, input, clientRequestId, {
        processed: !!ocr,
        reviewed: !!ocr,
      });
      let attachmentId: string | null = null;
      let invoiceFailed = false;
      if (invoice) {
        try {
          attachmentId = (await services!.attachments.replaceInvoice(created.id, invoice)).attachmentId;
        } catch {
          invoiceFailed = true;
        }
      }
      if (ocr && !created.replayed) {
        try {
          await services!.attachments.saveOcrResult({ maintenanceId: created.id, attachmentId, ...ocr });
        } catch {
          // Os campos revisados já estão na manutenção; o registro do OCR é só complementar.
        }
      }
      return { id: created.id, invoiceFailed };
    },
    onSettled: invalidate,
  });
}

export function useUpdateMaintenance(maintenance: Pick<Maintenance, 'id' | 'maintenanceDate' | 'odometer'>) {
  const services = useServices();
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: async ({ input, invoice }: { input: MaintenanceInput; invoice?: ImageBytes | null }) => {
      await services!.maintenances.update(maintenance.id, input, maintenance);
      let invoiceFailed = false;
      if (invoice) {
        try {
          await services!.attachments.replaceInvoice(maintenance.id, invoice);
        } catch {
          invoiceFailed = true;
        }
      }
      return { invoiceFailed };
    },
    onSettled: invalidate,
  });
}

export function useReplaceInvoice(maintenanceId: string) {
  const services = useServices();
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: (invoice: ImageBytes) => services!.attachments.replaceInvoice(maintenanceId, invoice),
    onSettled: invalidate,
  });
}

export function useRemoveInvoice() {
  const services = useServices();
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: ({ attachmentId, path }: { attachmentId: string; path: string }) => services!.attachments.removeInvoice(attachmentId, path),
    onSettled: invalidate,
  });
}

export function useDeleteMaintenance(maintenance: Pick<MaintenanceSummary, 'id' | 'vehicleId'>) {
  const services = useServices();
  const queryClient = useQueryClient();
  const userId = useUserId();
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: () => services!.maintenances.remove(maintenance.id),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: maintenanceKeys.detail(userId, maintenance.id) });
      await invalidate();
    },
  });
}
