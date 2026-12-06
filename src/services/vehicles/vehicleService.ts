/**
 * Garagem (seção 8): listagem, cadastro (RPC create_vehicle), edição,
 * quilometragem (RPC update_odometer) e exclusão (RPC delete_vehicle).
 * O hodômetro nunca é alterado direto na tabela (privilégio por coluna).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError, throwIfError } from '@/services/errors';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;

export const VEHICLE_PHOTOS_BUCKET = 'vehicle-photos';
export const MAINTENANCE_ATTACHMENTS_BUCKET = 'maintenance-attachments';

export interface Vehicle {
  id: string;
  vehicleTypeId: string;
  typeCode: string;
  typeName: string;
  otherTypeDescription: string | null;
  brandId: string | null;
  brandName: string | null;
  customBrand: string | null;
  modelId: string | null;
  modelName: string | null;
  customModel: string | null;
  manufactureYear: number;
  modelYear: number | null;
  engineDescription: string | null;
  licensePlate: string | null;
  currentOdometer: number;
  usageType: string | null;
  photoPath: string | null;
  createdAt: string;
}

export interface VehicleInput {
  vehicleTypeId: string;
  otherTypeDescription: string | null;
  brandId: string | null;
  customBrand: string | null;
  modelId: string | null;
  customModel: string | null;
  manufactureYear: number;
  modelYear: number | null;
  engineDescription: string | null;
  licensePlate: string | null;
  usageType: string | null;
}

export interface VehicleDependents {
  maintenances: number;
  reminders: number;
  files: number;
}

const SELECT =
  'id, vehicle_type_id, other_type_description, brand_id, custom_brand, model_id, custom_model, manufacture_year, model_year, engine_description, license_plate, current_odometer, usage_type, photo_path, created_at, vehicle_types(code, name), vehicle_brands(name), vehicle_models(name)';

interface Row {
  id: string;
  vehicle_type_id: string;
  other_type_description: string | null;
  brand_id: string | null;
  custom_brand: string | null;
  model_id: string | null;
  custom_model: string | null;
  manufacture_year: number;
  model_year: number | null;
  engine_description: string | null;
  license_plate: string | null;
  current_odometer: number;
  usage_type: string | null;
  photo_path: string | null;
  created_at: string;
  vehicle_types: { code: string; name: string } | null;
  vehicle_brands: { name: string } | null;
  vehicle_models: { name: string } | null;
}

function toVehicle(r: Row): Vehicle {
  return {
    id: r.id,
    vehicleTypeId: r.vehicle_type_id,
    typeCode: r.vehicle_types?.code ?? '',
    typeName: r.vehicle_types?.name ?? '',
    otherTypeDescription: r.other_type_description,
    brandId: r.brand_id,
    brandName: r.vehicle_brands?.name ?? null,
    customBrand: r.custom_brand,
    modelId: r.model_id,
    modelName: r.vehicle_models?.name ?? null,
    customModel: r.custom_model,
    manufactureYear: r.manufacture_year,
    modelYear: r.model_year,
    engineDescription: r.engine_description,
    licensePlate: r.license_plate,
    currentOdometer: r.current_odometer,
    usageType: r.usage_type,
    photoPath: r.photo_path,
    createdAt: r.created_at,
  };
}

/** Marca/modelo do catálogo OU manual: nunca os dois (o catálogo vale). */
function columns(input: VehicleInput) {
  return {
    vehicle_type_id: input.vehicleTypeId,
    other_type_description: input.otherTypeDescription,
    brand_id: input.brandId,
    custom_brand: input.brandId ? null : input.customBrand,
    model_id: input.modelId,
    custom_model: input.modelId ? null : input.customModel,
    manufacture_year: input.manufactureYear,
    model_year: input.modelYear,
    engine_description: input.engineDescription,
    license_plate: input.licensePlate,
    usage_type: input.usageType,
  };
}

export function createVehicleService(client: Client) {
  return {
    async list(): Promise<Vehicle[]> {
      const { data, error } = await client
        .from('vehicles')
        .select(SELECT)
        .eq('is_active', true)
        .order('created_at', { ascending: true });
      throwIfError(error);
      return ((data ?? []) as unknown as Row[]).map(toVehicle);
    },

    async get(id: string): Promise<Vehicle | null> {
      const { data, error } = await client.from('vehicles').select(SELECT).eq('id', id).maybeSingle();
      throwIfError(error);
      return data ? toVehicle(data as unknown as Row) : null;
    },

    /** Cria veículo + leitura de cadastro. clientRequestId evita duplicar em toque duplo. */
    async create(input: VehicleInput, odometer: number, clientRequestId: string): Promise<string> {
      const c = columns(input);
      const { data, error } = await client.rpc('create_vehicle', {
        p_vehicle_type_id: c.vehicle_type_id,
        p_manufacture_year: c.manufacture_year,
        p_current_odometer: odometer,
        p_brand_id: c.brand_id ?? undefined,
        p_model_id: c.model_id ?? undefined,
        p_custom_brand: c.custom_brand ?? undefined,
        p_custom_model: c.custom_model ?? undefined,
        p_other_type_description: c.other_type_description ?? undefined,
        p_model_year: c.model_year ?? undefined,
        p_engine_description: c.engine_description ?? undefined,
        p_license_plate: c.license_plate ?? undefined,
        p_usage_type: c.usage_type ?? undefined,
        p_client_request_id: clientRequestId,
      });
      throwIfError(error);
      return data as string;
    },

    async update(id: string, input: VehicleInput): Promise<void> {
      const { data, error } = await client.from('vehicles').update(columns(input)).eq('id', id).select('id');
      throwIfError(error);
      // A RLS não devolve erro para veículo alheio ou inexistente, só 0 linhas.
      if (data?.length !== 1) throw new AppError('Veículo não encontrado.', 'vehicle_not_found');
    },

    /** Atualização manual: o novo km precisa ser maior que o último registrado. */
    async updateOdometer(id: string, odometer: number): Promise<number> {
      const { data, error } = await client.rpc('update_odometer', { p_vehicle_id: id, p_odometer: odometer });
      throwIfError(error);
      return data as number;
    },

    /** O que a exclusão leva junto (aviso da seção 8.7). */
    async dependents(id: string): Promise<VehicleDependents> {
      const [maintenances, reminders, attachments, vehicle] = await Promise.all([
        client.from('maintenance_records').select('id', { count: 'exact', head: true }).eq('vehicle_id', id),
        client.from('maintenance_reminders').select('id', { count: 'exact', head: true }).eq('vehicle_id', id),
        client
          .from('maintenance_attachments')
          .select('id, maintenance_records!inner(vehicle_id)', { count: 'exact', head: true })
          .eq('maintenance_records.vehicle_id', id),
        client.from('vehicles').select('photo_path').eq('id', id).maybeSingle(),
      ]);
      for (const r of [maintenances, reminders, attachments, vehicle]) throwIfError(r.error);
      return {
        maintenances: maintenances.count ?? 0,
        reminders: reminders.count ?? 0,
        files: (attachments.count ?? 0) + (vehicle.data?.photo_path ? 1 : 0),
      };
    },

    /**
     * Exclui o veículo (cascata no banco) e apaga os arquivos do Storage.
     * Falha na limpeza não desfaz a exclusão: devolve os caminhos que sobraram
     * (o script de órfãos da Etapa 8 recolhe).
     */
    async remove(id: string): Promise<{ leftoverFiles: string[] }> {
      const { data, error } = await client.rpc('delete_vehicle', { p_vehicle_id: id });
      throwIfError(error);
      const paths = (data ?? {}) as { vehicle_photos?: string[]; maintenance_attachments?: string[] };
      const leftover: string[] = [];
      for (const [bucket, list] of [
        [VEHICLE_PHOTOS_BUCKET, paths.vehicle_photos ?? []],
        [MAINTENANCE_ATTACHMENTS_BUCKET, paths.maintenance_attachments ?? []],
      ] as const) {
        if (!list.length) continue;
        const { error: removeError } = await client.storage.from(bucket).remove([...list]);
        if (removeError) leftover.push(...list);
      }
      return { leftoverFiles: leftover };
    },
  };
}

export type VehicleService = ReturnType<typeof createVehicleService>;
