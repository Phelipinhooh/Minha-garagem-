import { createClient, processLock, type SupabaseClient } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from '@/config/env';
import { sessionStorage } from '@/services/auth/sessionStorage';

/**
 * Cliente único do Supabase. Sessão persistente com renovação automática
 * (ver src/features/auth/AuthProvider.tsx para o vínculo com o ciclo de vida
 * do app). Retorna null enquanto o projeto não estiver configurado no .env.
 */
let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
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
