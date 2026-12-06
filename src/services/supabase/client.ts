import { createClient, processLock, type SupabaseClient } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from '@/config/env';
import { sessionStorage } from '@/services/auth/sessionStorage';
import type { Database } from '@/types/database';

/**
 * Cliente único do Supabase. Sessão persistente com renovação automática
 * (ver src/features/auth/AuthProvider.tsx para o vínculo com o ciclo de vida
 * do app). Retorna null enquanto o projeto não estiver configurado no .env.
 */
export type AppSupabaseClient = SupabaseClient<Database>;

let client: AppSupabaseClient | null = null;

export function getSupabase(): AppSupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: sessionStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        lock: processLock,
      },
    });
  }
  return client;
}
