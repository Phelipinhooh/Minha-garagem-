/**
 * Busca todos os dados do usuário autenticado (a RLS garante que só os
 * próprios voltam) e monta o JSON de exportação no aparelho (D10).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { buildExport, type ExportData, type ExportRow, type UserDataExport } from '@/domain/export/buildExport';
import { throwIfError } from '@/services/errors';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;
type TableName = keyof Database['public']['Tables'] | keyof Database['public']['Views'];

const PAGE = 500;

export function createExportService(client: Client) {
  async function fetchAll(table: TableName, apply?: (q: any) => any): Promise<ExportRow[]> {
    const rows: ExportRow[] = [];
    for (let from = 0; ; from += PAGE) {
      // Nome da tabela vem de uma lista fixa; o tipo genérico do builder não une tabelas e views.
      let query: any = client.from(table as 'vehicles').select('*');
      if (apply) query = apply(query);
      const { data, error } = await query.order('created_at', { ascending: true }).range(from, from + PAGE - 1);
      throwIfError(error);
      rows.push(...((data ?? []) as ExportRow[]));
      if (!data || data.length < PAGE) return rows;
    }
  }

  return {
    async collect(): Promise<ExportData> {
      const [
        profile,
        consents,
        vehicles,
        readings,
        corrections,
        maintenances,
        items,
        attachments,
        ocr,
        reminders,
        categories,
      ] = await Promise.all([
        fetchAll('profiles'),
        fetchAll('user_consents'),
        fetchAll('vehicles'),
        fetchAll('odometer_readings'),
        fetchAll('odometer_corrections'),
        fetchAll('maintenance_records'),
        fetchAll('maintenance_items'),
        fetchAll('maintenance_attachments'),
        fetchAll('maintenance_ocr_results'),
        fetchAll('maintenance_reminders'),
        fetchAll('maintenance_categories', (q) => q.eq('is_system', false)),
      ]);
      return {
        profile,
        consents,
        vehicles,
        odometer_readings: readings,
        odometer_corrections: corrections,
        maintenance_records: maintenances,
        maintenance_items: items,
        maintenance_attachments: attachments,
        maintenance_ocr_results: ocr,
        maintenance_reminders: reminders,
        custom_categories: categories,
      };
    },

    async build(appVersion: string, now = new Date()): Promise<UserDataExport> {
      return buildExport(await this.collect(), { generatedAt: now, appVersion });
    },
  };
}

export type ExportService = ReturnType<typeof createExportService>;
