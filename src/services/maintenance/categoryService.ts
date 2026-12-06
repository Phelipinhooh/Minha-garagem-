/**
 * Tipos de manutenção (seções 9.2 a 9.4): categorias do sistema (comuns e
 * específicas do tipo de veículo) e personalizadas do próprio usuário.
 * A RLS garante que ninguém vê as categorias personalizadas de outra pessoa.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError, throwIfError } from '@/services/errors';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;

export interface MaintenanceCategory {
  id: string;
  name: string;
  description: string | null;
  vehicleTypeId: string | null;
  isSystem: boolean;
}

interface Row {
  id: string;
  name: string;
  description: string | null;
  vehicle_type_id: string | null;
  is_system: boolean;
  sort_order: number;
}

const toCategory = (r: Row): MaintenanceCategory => ({
  id: r.id,
  name: r.name,
  description: r.description,
  vehicleTypeId: r.vehicle_type_id,
  isSystem: r.is_system,
});

/**
 * Ordem da lista: comuns do sistema (com "Outros" por último), depois as
 * específicas do tipo e por fim as personalizadas, em ordem alfabética.
 */
export function sortCategories(rows: Row[]): MaintenanceCategory[] {
  const rank = (r: Row) => (r.is_system ? (r.name === 'Outros' ? 2 : r.vehicle_type_id ? 1 : 0) : 3);
  return [...rows]
    .sort((a, b) => rank(a) - rank(b) || a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'pt-BR'))
    .map(toCategory);
}

export function createCategoryService(client: Client) {
  return {
    /** Categorias que valem para o tipo do veículo (as comuns têm tipo nulo). */
    async forVehicleType(vehicleTypeId: string): Promise<MaintenanceCategory[]> {
      const { data, error } = await client
        .from('maintenance_categories')
        .select('id, name, description, vehicle_type_id, is_system, sort_order')
        .eq('is_active', true)
        .or(`vehicle_type_id.is.null,vehicle_type_id.eq.${vehicleTypeId}`);
      throwIfError(error);
      return sortCategories((data ?? []) as Row[]);
    },

    /** Cria um tipo personalizado, válido para todos os veículos do usuário. */
    async createCustom(name: string, description?: string | null): Promise<MaintenanceCategory> {
      const clean = name.trim();
      if (!clean || clean.length > 80) throw new AppError('Informe um nome de até 80 caracteres.', 'invalid_category_name');
      const { data, error } = await client
        .from('maintenance_categories')
        .insert({ name: clean, description: description?.trim() || null })
        .select('id, name, description, vehicle_type_id, is_system, sort_order')
        .single();
      if (error?.code === '23505') throw new AppError('Você já tem um tipo de manutenção com esse nome.', 'duplicate_category');
      throwIfError(error);
      return toCategory(data as Row);
    },
  };
}

export type CategoryService = ReturnType<typeof createCategoryService>;
