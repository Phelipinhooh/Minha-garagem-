import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { AppSafeAreaProvider } from '@/components/ui/AppSafeAreaProvider';
import { isProduction } from '@/config/env';
import { AuthProvider, useAuth, useIsAuthenticated } from '@/features/auth/AuthProvider';
import { useConsentGate } from '@/features/consents/useConsents';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Na web/renderização estática não há splash nativo.
});

function RootNavigator() {
  const { status, session } = useAuth();
  const isAuthenticated = useIsAuthenticated();
  const consentGate = useConsentGate();
  const queryClient = useQueryClient();
  const canUseApp = isAuthenticated && !consentGate.needsUpdate;
  const loading = status === 'loading' || (isAuthenticated && consentGate.loading);

  useEffect(() => {
    if (!loading) SplashScreen.hide();
  }, [loading]);

  // Ao sair (ou trocar de conta), nenhum dado em cache sobrevive.
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) queryClient.clear();
  }, [userId, queryClient]);

  if (loading) return null; // splash nativo continua visível

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        // Cabeçalho escuro como o das abas: no app da Tela de Início do iPhone a
        // barra de status (black-translucent) tem texto branco sobre o cabeçalho.
        headerStyle: { backgroundColor: colors.brandBackground },
        headerTintColor: colors.textOnBrand,
      }}
    >
      <Stack.Protected guard={canUseApp}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="vehicles/new" options={{ headerShown: true, title: 'Adicionar veículo' }} />
        <Stack.Screen name="vehicles/[id]/index" options={{ headerShown: true, title: 'Veículo' }} />
        <Stack.Screen name="vehicles/[id]/edit" options={{ headerShown: true, title: 'Editar veículo' }} />
        <Stack.Screen name="vehicles/[id]/maintenance/index" options={{ headerShown: true, title: 'Histórico' }} />
        <Stack.Screen name="vehicles/[id]/odometer" options={{ headerShown: true, title: 'Hodômetro' }} />
        <Stack.Screen name="vehicles/[id]/maintenance/new" options={{ headerShown: true, title: 'Registrar manutenção' }} />
        <Stack.Screen name="maintenances/[id]/index" options={{ headerShown: true, title: 'Manutenção' }} />
        <Stack.Screen name="maintenances/[id]/edit" options={{ headerShown: true, title: 'Editar manutenção' }} />
        <Stack.Screen name="reminders/new" options={{ headerShown: true, title: 'Novo lembrete' }} />
        <Stack.Screen name="reminders/[id]/edit" options={{ headerShown: true, title: 'Editar lembrete' }} />
        <Stack.Screen name="profile/change-password" options={{ headerShown: true, title: 'Alterar senha' }} />
        <Stack.Screen name="profile/consents" options={{ headerShown: true, title: 'Consentimentos' }} />
        <Stack.Screen name="profile/privacy" options={{ headerShown: true, title: 'Meus dados e privacidade' }} />
        <Stack.Protected guard={!isProduction}>
          <Stack.Screen name="dev/ocr-spike" options={{ headerShown: true, title: 'Teste de OCR' }} />
        </Stack.Protected>
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated && !canUseApp}>
        <Stack.Screen name="consent-update" />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      {/* Termos e Privacidade: acessíveis com ou sem conta. */}
      <Stack.Screen name="legal/terms" options={{ headerShown: true, title: 'Termos de Uso' }} />
      <Stack.Screen name="legal/privacy" options={{ headerShown: true, title: 'Política de Privacidade' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 2, staleTime: 30_000 } } }),
  );
  return (
    <AppSafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="auto" />
          <RootNavigator />
        </AuthProvider>
      </QueryClientProvider>
    </AppSafeAreaProvider>
  );
}
