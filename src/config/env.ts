/**
 * Variáveis públicas de ambiente (prefixo EXPO_PUBLIC_, embutidas no build).
 * Nada aqui é segredo: a chave anon/publishable do Supabase é pública por
 * definição e protegida por RLS. A service_role NUNCA entra no app.
 */
export type AppEnv = 'development' | 'staging' | 'production';

const rawEnv = process.env.EXPO_PUBLIC_APP_ENV;

export const appEnv: AppEnv =
  rawEnv === 'production' || rawEnv === 'staging' ? rawEnv : 'development';

export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured = supabaseUrl.length > 0 && supabaseAnonKey.length > 0;

export const isProduction = appEnv === 'production';
