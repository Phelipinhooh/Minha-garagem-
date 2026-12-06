import { Redirect } from 'expo-router';

import { useIsAuthenticated } from '@/features/auth/AuthProvider';

/** Splash → verificação de sessão → Garagem ou Login. */
export default function Index() {
  return <Redirect href={useIsAuthenticated() ? '/garage' : '/login'} />;
}
