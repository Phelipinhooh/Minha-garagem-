import { Redirect } from 'expo-router';

import { useIsAuthenticated } from '@/features/auth/AuthProvider';
import { useConsentGate } from '@/features/consents/useConsents';

/** Splash → verificação de sessão (e dos consentimentos) → Garagem ou Login. */
export default function Index() {
  const isAuthenticated = useIsAuthenticated();
  const { needsUpdate } = useConsentGate();
  if (!isAuthenticated) return <Redirect href="/login" />;
  return <Redirect href={needsUpdate ? '/consent-update' : '/garage'} />;
}
