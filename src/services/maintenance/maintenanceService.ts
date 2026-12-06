/**
 * Manutenções (seções 10 e 11): cadastro pela RPC create_maintenance
 * (transacional: valida o km, grava a manutenção, a leitura e atualiza o
 * hodômetro), edição (data e km só pela RPC update_maintenance), exclusão
 * pela RPC delete_maintenance (nunca reduz o hodômetro).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { type HistoryFilters, normalizeFilters } from '@/domain/history';
import type { WarrantyType } from '@/domain/maintenance';
import { parseStoredOcr, type StoredOcr, type StoredOcrRow } from '@/domain/ocr/storedOcr';
import type { MaintenanceInput } from '@/schemas/maintenance';
import { AppError, throwIfError } from '@/services/errors';
import { MAINTENANCE_ATTACHMENTS_BUCKET } from '@/services/vehicles/vehicleService';
import type { Database, Json } from '@/types/database';

type Client = SupabaseClient<Database>;

export interface MaintenanceItem {
  id: string;
  itemName: string;
  itemBrand: string | null;
  quantity: number | null;
  totalAmount: number | null;
}

export interface MaintenanceAttachment {
  id: string;
  filePath: string;
  fileSize: number;
  documentType: 'invoice' | 'odometer';
}

export interface MaintenanceSummary {
  id: string;
  vehicleId: string;
  categoryId: string;
  categoryName: string;
  categoryIsSystem: boolean;
  customType: string | null;
  itemName: string;
  maintenanceDate: string;
  odometer: number;
  amount: number | null;
  workshopName: string | null;
  isRetroactive: boolean;
  hasInvoice: boolean;
}

export interface Maintenance extends MaintenanceSummary {
  itemBrand: string | null;
  itemModel: string | null;
  warrantyType: WarrantyType | null;
  warrantyDays: number | null;
  warrantyMonths: number | null;
  warrantyOdometer: number | null;
  warrantyExpirationDate: string | null;
  notes: string | null;
  ocrProcessed: boolean;
  ocrReviewed: boolean;
  createdAt: string;
  items: MaintenanceItem[];
  invoice: MaintenanceAttachment | null;
  /** Dados lidos da nota no aparelho e revisados pelo usuário (sem texto bruto). */
  ocr: StoredOcr | null;
}

export interface OdometerContext {
  lastOdometer: number;
  lastReadingDate: string;
}

export interface CreateMaintenanceResult {
  id: string;
  currentOdometer: number;
  isRetroactive: boolean;
  replayed: boolean;
}

const SUMMARY =
  'id, vehicle_id, maintenance_category_id, custom_type, item_name, maintenance_date, odometer, amount, workshop_name, is_retroactive, maintenance_categories(name, is_system), maintenance_attachments(document_type)';
const DETAIL =
  'id, vehicle_id, maintenance_category_id, custom_type, item_name, item_brand, item_model, maintenance_date, odometer, amount, workshop_name, warranty_type, warranty_days, warranty_months, warranty_odometer, warranty_expiration_date, notes, ocr_processed, ocr_reviewed, is_retroactive, created_at, maintenance_categories(name, is_system), maintenance_items(id, item_name, item_brand, quantity, total_amount, created_at), maintenance_attachments(id, file_path, file_size, document_type), maintenance_ocr_results(provider, extracted_data, reviewed_by_user, processed_at)';

interface SummaryRow {
  id: string;
  vehicle_id: string;
  maintenance_category_id: string;
  custom_type: string | null;
  item_name: string;
  maintenance_date: string;
  odometer: number;
  amount: number | null;
  workshop_name: string | null;
  is_retroactive: boolean;
  maintenance_categories: { name: string; is_system: boolean } | null;
  maintenance_attachments: { document_type: string }[] | null;
}

interface DetailRow extends Omit<SummaryRow, 'maintenance_attachments'> {
  item_brand: string | null;
  item_model: string | null;
  warranty_type: string | null;
  warranty_days: number | null;
  warranty_months: number | null;
  warranty_odometer: number | null;
  warranty_expiration_date: string | null;
  notes: string | null;
  ocr_processed: boolean;
  ocr_reviewed: boolean;
  created_at: string;
  maintenance_items:
    | { id: string; item_name: string; item_brand: string | null; quantity: number | null; total_amount: number | null; created_at: string }[]
    | null;
  maintenance_attachments: { id: string; file_path: string; file_size: number; document_type: string }[] | null;
  maintenance_ocr_results: StoredOcrRow[] | null;
}

const num = (v: number | string | null): number | null => (v === null ? null : Number(v));

function toSummary(r: SummaryRow): MaintenanceSummary {
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    categoryId: r.maintenance_category_id,
    categoryName: r.maintenance_categories?.name ?? '',
    categoryIsSystem: r.maintenance_categories?.is_system ?? true,
    customType: r.custom_type,
    itemName: r.item_name,
    maintenanceDate: r.maintenance_date,
    odometer: r.odometer,
    amount: num(r.amount),
    workshopName: r.workshop_name,
    isRetroactive: r.is_retroactive,
    hasInvoice: (r.maintenance_attachments ?? []).some((a) => a.document_type === 'invoice'),
  };
}

function toMaintenance(r: DetailRow): Maintenance {
  const invoice = (r.maintenance_attachments ?? []).find((a) => a.document_type === 'invoice');
  return {
    ...toSummary({ ...r, maintenance_attachments: r.maintenance_attachments }),
    itemBrand: r.item_brand,
    itemModel: r.item_model,
    warrantyType: (r.warranty_type as WarrantyType | null) ?? null,
    warrantyDays: r.warranty_days,
    warrantyMonths: r.warranty_months,
    warrantyOdometer: r.warranty_odometer,
    warrantyExpirationDate: r.warranty_expiration_date,
    notes: r.notes,
    ocrProcessed: r.ocr_processed,
    ocrReviewed: r.ocr_reviewed,
    createdAt: r.created_at,
    items: [...(r.maintenance_items ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((i) => ({
        id: i.id,
        itemName: i.item_name,
        itemBrand: i.item_brand,
        quantity: num(i.quantity),
        totalAmount: num(i.total_amount),
      })),
    invoice: invoice
      ? { id: invoice.id, filePath: invoice.file_path, fileSize: invoice.file_size, documentType: 'invoice' }
      : null,
    ocr: parseStoredOcr(
      [...(r.maintenance_ocr_results ?? [])].sort((a, b) => b.processed_at.localeCompare(a.processed_at))[0],
    ),
  };
}

/** Campos descritivos que o app pode editar direto (privilégio por coluna). */
function descriptiveColumns(input: MaintenanceInput) {
  return {
    maintenance_category_id: input.categoryId,
    custom_type: input.customType,
    item_name: input.itemName,
    item_brand: input.itemBrand,
    item_model: input.itemModel,
    amount: input.amount,
    workshop_name: input.workshopName,
    warranty_type: input.warrantyType,
    warranty_days: input.warrantyDays,
    warranty_months: input.warrantyMonths,
    warranty_odometer: input.warrantyOdometer,
    warranty_expiration_date: input.warrantyExpirationDate,
    notes: input.notes,
  };
}

const itemsJson = (input: MaintenanceInput): Json =>
  input.items.map((i) => ({
    item_name: i.itemName,
    item_brand: i.itemBrand,
    quantity: i.quantity,
    total_amount: i.totalAmount,
  }));

export function createMaintenanceService(client: Client) {
  return {
    /**
     * Histórico do veículo: mais recente primeiro (no mesmo dia, maior km
     * primeiro). Filtros (seção 11.2) aplicados no banco, todos combináveis:
     * tipo e período (datas inclusivas).
     */
    async listByVehicle(vehicleId: string, filters: HistoryFilters = {}): Promise<MaintenanceSummary[]> {
      const f = normalizeFilters(filters);
      let query = client.from('maintenance_records').select(SUMMARY).eq('vehicle_id', vehicleId);
      if (f.categoryId) query = query.eq('maintenance_category_id', f.categoryId);
      if (f.from) query = query.gte('maintenance_date', f.from);
      if (f.to) query = query.lte('maintenance_date', f.to);
      const { data, error } = await query
        .order('maintenance_date', { ascending: false })
        .order('odometer', { ascending: false });
      throwIfError(error);
      return ((data ?? []) as unknown as SummaryRow[]).map(toSummary);
    },

    async get(id: string): Promise<Maintenance | null> {
      const { data, error } = await client.from('maintenance_records').select(DETAIL).eq('id', id).maybeSingle();
      throwIfError(error);
      return data ? toMaintenance(data as unknown as DetailRow) : null;
    },

    /** Última leitura do hodômetro (validação imediata no formulário). */
    async odometerContext(vehicleId: string): Promise<OdometerContext | null> {
      const { data, error } = await client
        .from('odometer_readings')
        .select('odometer_value, reading_date')
        .eq('vehicle_id', vehicleId)
        .order('odometer_value', { ascending: false })
        .limit(1)
        .maybeSingle();
      throwIfError(error);
      return data ? { lastOdometer: data.odometer_value, lastReadingDate: data.reading_date } : null;
    },

    /**
     * Cadastra a manutenção de forma atômica. clientRequestId torna a chamada
     * idempotente: repetir (toque duplo, nova tentativa) não duplica o registro.
     */
    async create(
      vehicleId: string,
      input: MaintenanceInput,
      clientRequestId: string,
      ocr: { processed: boolean; reviewed: boolean } = { processed: false, reviewed: false },
    ): Promise<CreateMaintenanceResult> {
      const { data, error } = await client.rpc('create_maintenance', {
        p_vehicle_id: vehicleId,
        p_client_request_id: clientRequestId,
        p_maintenance_category_id: input.categoryId,
        p_item_name: input.itemName,
        p_maintenance_date: input.maintenanceDate,
        p_odometer: input.odometer,
        p_custom_type: input.customType ?? undefined,
        p_item_brand: input.itemBrand ?? undefined,
        p_item_model: input.itemModel ?? undefined,
        p_amount: input.amount ?? undefined,
        p_workshop_name: input.workshopName ?? undefined,
        p_warranty_type: input.warrantyType ?? undefined,
        p_warranty_days: input.warrantyDays ?? undefined,
        p_warranty_months: input.warrantyMonths ?? undefined,
        p_warranty_odometer: input.warrantyOdometer ?? undefined,
        p_warranty_expiration_date: input.warrantyExpirationDate ?? undefined,
        p_notes: input.notes ?? undefined,
        p_ocr_processed: ocr.processed,
        p_ocr_reviewed: ocr.reviewed,
        p_items: itemsJson(input),
      });
      throwIfError(error);
      const r = data as { maintenance_id: string; current_odometer: number; is_retroactive: boolean; replayed: boolean };
      return { id: r.maintenance_id, currentOdometer: r.current_odometer, isRetroactive: r.is_retroactive, replayed: r.replayed };
    },

    /**
     * Edição. Data/km passam primeiro pela RPC (que valida a ordem das
     * leituras e nunca reduz o hodômetro); só então os demais campos e os itens.
     */
    async update(id: string, input: MaintenanceInput, original: Pick<Maintenance, 'maintenanceDate' | 'odometer'>): Promise<void> {
      if (input.maintenanceDate !== original.maintenanceDate || input.odometer !== original.odometer) {
        const { error } = await client.rpc('update_maintenance', {
          p_maintenance_id: id,
          p_maintenance_date: input.maintenanceDate,
          p_odometer: input.odometer,
        });
        throwIfError(error);
      }
      const { data, error } = await client.from('maintenance_records').update(descriptiveColumns(input)).eq('id', id).select('id');
      throwIfError(error);
      if (data?.length !== 1) throw new AppError('Manutenção não encontrada.', 'maintenance_not_found');

      const { data: userData } = await client.auth.getSession();
      const userId = userData.session?.user.id;
      if (!userId) throw new AppError('Sua sessão expirou. Entre novamente.', 'session_not_found');
      const { error: delError } = await client.from('maintenance_items').delete().eq('maintenance_id', id);
      throwIfError(delError);
      if (input.items.length) {
        const { error: insError } = await client.from('maintenance_items').insert(
          input.items.map((i) => ({
            user_id: userId,
            maintenance_id: id,
            item_name: i.itemName,
            item_brand: i.itemBrand,
            quantity: i.quantity,
            total_amount: i.totalAmount,
          })),
        );
        throwIfError(insError);
      }
    },

    /**
     * Exclui a manutenção (itens, anexos e OCR em cascata) e apaga os arquivos.
     * O hodômetro não muda. Falha na limpeza devolve os caminhos que sobraram.
     */
    async remove(id: string): Promise<{ leftoverFiles: string[] }> {
      const { data, error } = await client.rpc('delete_maintenance', { p_maintenance_id: id });
      throwIfError(error);
      const paths = ((data ?? {}) as { maintenance_attachments?: string[] }).maintenance_attachments ?? [];
      if (!paths.length) return { leftoverFiles: [] };
      const { error: removeError } = await client.storage.from(MAINTENANCE_ATTACHMENTS_BUCKET).remove(paths);
      return { leftoverFiles: removeError ? paths : [] };
    },
  };
}

export type MaintenanceService = ReturnType<typeof createMaintenanceService>;
