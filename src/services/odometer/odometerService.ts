/**
 * Hodômetro (D5, seções 8.6 e 11.4): leituras do veículo, auditoria das
 * correções e a correção auditada pela RPC correct_odometer_reading — a única
 * via que pode reduzir o km, sempre com motivo e respeitando a ordem das
 * leituras vizinhas (regra no banco).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { compareReadings } from '@/domain/history';
import { AppError, throwIfError } from '@/services/errors';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;

export interface OdometerReading {
  id: string;
  vehicleId: string;
  odometer: number;
  readingDate: string;
  sourceType: string;
  createdAt: string;
  maintenanceId: string | null;
  maintenanceItemName: string | null;
}

export interface OdometerCorrection {
  id: string;
  readingId: string;
  oldValue: number;
  newValue: number;
  readingDate: string;
  reason: string;
  createdAt: string;
}

interface ReadingRow {
  id: string;
  vehicle_id: string;
  odometer_value: number;
  reading_date: string;
  source_type: string;
  created_at: string;
  maintenance_id: string | null;
  maintenance_records: { item_name: string } | null;
}

export function createOdometerService(client: Client) {
  return {
    /** Leituras em ordem cronológica (data, registro, km), como o banco as compara. */
    async listReadings(vehicleId: string): Promise<OdometerReading[]> {
      const { data, error } = await client
        .from('odometer_readings')
        .select('id, vehicle_id, odometer_value, reading_date, source_type, created_at, maintenance_id, maintenance_records!odometer_readings_maintenance_fk(item_name)')
        .eq('vehicle_id', vehicleId);
      throwIfError(error);
      return ((data ?? []) as unknown as ReadingRow[])
        .map((r) => ({
          id: r.id,
          vehicleId: r.vehicle_id,
          odometer: r.odometer_value,
          readingDate: r.reading_date,
          sourceType: r.source_type,
          createdAt: r.created_at,
          maintenanceId: r.maintenance_id,
          maintenanceItemName: r.maintenance_records?.item_name ?? null,
        }))
        .sort(compareReadings);
    },

    /** Auditoria: correções mais recentes primeiro. */
    async listCorrections(vehicleId: string): Promise<OdometerCorrection[]> {
      const { data, error } = await client
        .from('odometer_corrections')
        .select('id, reading_id, old_value, new_value, reading_date, reason, created_at')
        .eq('vehicle_id', vehicleId)
        .order('created_at', { ascending: false });
      throwIfError(error);
      return (data ?? []).map((c) => ({
        id: c.id,
        readingId: c.reading_id,
        oldValue: c.old_value,
        newValue: c.new_value,
        readingDate: c.reading_date,
        reason: c.reason,
        createdAt: c.created_at,
      }));
    },

    /** Corrige uma leitura (auditado). Devolve o km atual do veículo depois da correção. */
    async correct(readingId: string, newValue: number, reason: string): Promise<{ currentOdometer: number }> {
      const { data, error } = await client.rpc('correct_odometer_reading', {
        p_reading_id: readingId,
        p_new_value: newValue,
        p_reason: reason.trim(),
      });
      throwIfError(error);
      const current = (data as { current_odometer?: number } | null)?.current_odometer;
      if (typeof current !== 'number') throw new AppError('Resposta inesperada ao corrigir a quilometragem.', 'unexpected');
      return { currentOdometer: current };
    },
  };
}

export type OdometerService = ReturnType<typeof createOdometerService>;
