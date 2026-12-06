/** Perfil básico (seção 7.7): nome, e-mail, data de cadastro, preferências. */
import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError, throwIfError } from '@/services/errors';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;

export interface Profile {
  id: string;
  fullName: string | null;
  email: string | null;
  createdAt: string;
  notificationsEnabled: boolean;
}

export function createProfileService(client: Client) {
  return {
    async getProfile(): Promise<Profile> {
      const { data, error } = await client
        .from('profiles')
        .select('id, full_name, email, created_at, notifications_enabled')
        .single();
      throwIfError(error);
      if (!data) throw new AppError('Perfil não encontrado.', 'profile_not_found');
      return {
        id: data.id,
        fullName: data.full_name,
        email: data.email,
        createdAt: data.created_at,
        notificationsEnabled: data.notifications_enabled,
      };
    },

    async updateName(userId: string, fullName: string): Promise<void> {
      const { error } = await client.from('profiles').update({ full_name: fullName.trim() }).eq('id', userId);
      throwIfError(error);
    },

    async setNotificationsEnabled(userId: string, enabled: boolean): Promise<void> {
      const { error } = await client.from('profiles').update({ notifications_enabled: enabled }).eq('id', userId);
      throwIfError(error);
    },
  };
}

export type ProfileService = ReturnType<typeof createProfileService>;
