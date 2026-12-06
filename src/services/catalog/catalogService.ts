/** Catálogo de tipos, marcas e modelos (seed versionado, só leitura no app). */
import type { SupabaseClient } from '@supabase/supabase-js';

import { throwIfError } from '@/services/errors';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;

export interface CatalogType {
  id: string;
  code: string;
  name: string;
}
export interface CatalogItem {
  id: string;
  name: string;
}

export function createCatalogService(client: Client) {
  return {
    async types(): Promise<CatalogType[]> {
      const { data, error } = await client
        .from('vehicle_types')
        .select('id, code, name')
        .eq('is_active', true)
        .order('sort_order')
        .order('name');
      throwIfError(error);
      return data ?? [];
    },

    async brands(vehicleTypeId: string): Promise<CatalogItem[]> {
      const { data, error } = await client
        .from('vehicle_brands')
        .select('id, name')
        .eq('vehicle_type_id', vehicleTypeId)
        .eq('is_active', true)
        .order('name');
      throwIfError(error);
      return data ?? [];
    },

    async models(brandId: string): Promise<CatalogItem[]> {
      const { data, error } = await client
        .from('vehicle_models')
        .select('id, name')
        .eq('brand_id', brandId)
        .eq('is_active', true)
        .order('name');
      throwIfError(error);
      return data ?? [];
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
