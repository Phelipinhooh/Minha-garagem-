import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { isProduction, isSupabaseConfigured } from '@/config/env';
import { getSupabase } from '@/services/supabase/client';

export type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  /** Modo de visualização sem backend, só fora de produção e sem Supabase configurado. */
  previewMode: boolean;
  canUsePreview: boolean;
  enterPreview(): void;
  signOut(): Promise<void>;
  /**
   * Recuperação de senha em andamento: o código já autenticou, mas a nova
   * senha ainda não foi gravada. Mantém o usuário no fluxo de recuperação.
   */
  recoveryInProgress: boolean;
  setRecoveryInProgress(value: boolean): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>(isSupabaseConfigured ? 'loading' : 'signedOut');
  const [previewMode, setPreviewMode] = useState(false);
  const [recoveryInProgress, setRecoveryInProgress] = useState(false);
  const canUsePreview = !isSupabaseConfigured && !isProduction;

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    // Restaura a sessão persistida. Falha de rede não desloga: o supabase-js
    // mantém a sessão local e tenta renovar depois.
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setStatus(data.session ? 'signedIn' : 'signedOut');
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setStatus(next ? 'signedIn' : 'signedOut');
    });

    // No nativo, a renovação automática acompanha o app em primeiro plano.
    // Na web, o supabase-js já acompanha a visibilidade da aba.
    let appStateSub: { remove(): void } | undefined;
    if (Platform.OS !== 'web') {
      if (AppState.currentState === 'active') supabase.auth.startAutoRefresh();
      appStateSub = AppState.addEventListener('change', (state) => {
        if (state === 'active') supabase.auth.startAutoRefresh();
        else supabase.auth.stopAutoRefresh();
      });
    }

    return () => {
      subscription.subscription.unsubscribe();
      appStateSub?.remove();
    };
  }, []);

  const enterPreview = useCallback(() => {
    if (canUsePreview) setPreviewMode(true);
  }, [canUsePreview]);

  const signOut = useCallback(async () => {
    setPreviewMode(false);
    const supabase = getSupabase();
    // scope 'local': encerra a sessão deste aparelho mesmo sem rede.
    if (supabase) await supabase.auth.signOut({ scope: 'local' });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      previewMode,
      canUsePreview,
      enterPreview,
      signOut,
      recoveryInProgress,
      setRecoveryInProgress,
    }),
    [status, session, previewMode, canUsePreview, enterPreview, signOut, recoveryInProgress],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>.');
  return ctx;
}

/** Usuário pode ver as áreas autenticadas (sessão real ou pré-visualização de desenvolvimento). */
export function useIsAuthenticated(): boolean {
  const { status, previewMode, recoveryInProgress } = useAuth();
  return (status === 'signedIn' && !recoveryInProgress) || previewMode;
}
