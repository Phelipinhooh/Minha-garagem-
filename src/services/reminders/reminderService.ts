/**
 * Lembretes simples (seção 12): CRUD direto na tabela (a RLS garante que só
 * o dono lê e grava; o banco exige pelo menos um critério de vencimento).
 * O status (em dia, próximo, vencido) NÃO é gravado: é calculado no app a
 * partir da data e do hodômetro atual (src/domain/reminders.ts).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import type { ReminderInput } from '@/schemas/reminder';
import { AppError, throwIfError } from '@/services/errors';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;

export interface Reminder {
  id: string;
  vehicleId: string;
  categoryId: string;
  categoryName: string;
  description: string;
  targetDate: string | null;
  targetOdometer: number | null;
  status: 'active' | 'completed' | 'cancelled';
  notes: string | null;
  notificationEnabled: boolean;
  completedAt: string | null;
  createdAt: string;
}

const COLUMNS =
  'id, vehicle_id, maintenance_category_id, description, target_date, target_odometer, status, notes, notification_enabled, completed_at, created_at, maintenance_categories(name)';

interface Row {
  id: string;
  vehicle_id: string;
  maintenance_category_id: string;
  description: string;
  target_date: string | null;
  target_odometer: number | null;
  status: string;
  notes: string | null;
  notification_enabled: boolean;
  completed_at: string | null;
  created_at: string;
  maintenance_categories: { name: string } | { name: string }[] | null;
}

const first = <T>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export const toReminder = (r: Row): Reminder => ({
  id: r.id,
  vehicleId: r.vehicle_id,
  categoryId: r.maintenance_category_id,
  categoryName: first(r.maintenance_categories)?.name ?? 'Manutenção',
  description: r.description,
  targetDate: r.target_date,
  targetOdometer: r.target_odometer,
  status: r.status === 'completed' || r.status === 'cancelled' ? r.status : 'active',
  notes: r.notes,
  notificationEnabled: r.notification_enabled,
  completedAt: r.completed_at,
  createdAt: r.created_at,
});

const columnsOf = (input: ReminderInput) => ({
  maintenance_category_id: input.categoryId,
  description: input.description,
  target_date: input.targetDate,
  target_odometer: input.targetOdometer,
  notes: input.notes,
  notification_enabled: input.notificationEnabled,
});

export function createReminderService(client: Client) {
  return {
    /** Todos os lembretes do usuário (ou de um veículo). A ordem por urgência é do domínio. */
    async list(vehicleId?: string): Promise<Reminder[]> {
      let query = client.from('maintenance_reminders').select(COLUMNS).neq('status', 'cancelled');
      if (vehicleId) query = query.eq('vehicle_id', vehicleId);
      const { data, error } = await query.order('created_at', { ascending: false });
      throwIfError(error);
      return ((data ?? []) as unknown as Row[]).map(toReminder);
    },

    async get(id: string): Promise<Reminder | null> {
      const { data, error } = await client.from('maintenance_reminders').select(COLUMNS).eq('id', id).maybeSingle();
      throwIfError(error);
      return data ? toReminder(data as unknown as Row) : null;
    },

    async create(input: ReminderInput): Promise<Reminder> {
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) throw new AppError('Sessão expirada. Entre novamente.', 'not_authenticated');
      const { data, error } = await client
        .from('maintenance_reminders')
        .insert({ user_id: auth.user.id, vehicle_id: input.vehicleId, ...columnsOf(input) })
        .select(COLUMNS)
        .single();
      throwIfError(error);
      return toReminder(data as unknown as Row);
    },

    /** O veículo não muda na edição (o lembrete pertence a ele). */
    async update(id: string, input: ReminderInput): Promise<void> {
      const { error } = await client.from('maintenance_reminders').update(columnsOf(input)).eq('id', id);
      throwIfError(error);
    },

    async complete(id: string): Promise<void> {
      const { error } = await client
        .from('maintenance_reminders')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', id);
      throwIfError(error);
    },

    async reopen(id: string): Promise<void> {
      const { error } = await client.from('maintenance_reminders').update({ status: 'active', completed_at: null }).eq('id', id);
      throwIfError(error);
    },

    async remove(id: string): Promise<void> {
      const { error } = await client.from('maintenance_reminders').delete().eq('id', id);
      throwIfError(error);
    },
  };
}
