import { useMemo } from 'react';

import { createAuthService } from '@/services/auth/authService';
import { createConsentService } from '@/services/consents/consentService';
import { createExportService } from '@/services/export/exportService';
import { createProfileService } from '@/services/profile/profileService';
import { getSupabase } from '@/services/supabase/client';

/** Serviços do app ligados ao cliente Supabase único (telas não acessam o banco direto). */
export function useServices() {
  return useMemo(() => {
    const client = getSupabase();
    if (!client) return null;
    return {
      auth: createAuthService(client),
      profile: createProfileService(client),
      consents: createConsentService(client),
      export: createExportService(client),
    };
  }, []);
}

export type AppServices = NonNullable<ReturnType<typeof useServices>>;

