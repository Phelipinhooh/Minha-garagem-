import { useMemo } from 'react';

import { createAuthService } from '@/services/auth/authService';
import { createCatalogService } from '@/services/catalog/catalogService';
import { createConsentService } from '@/services/consents/consentService';
import { createExportService } from '@/services/export/exportService';
import { createProfileService } from '@/services/profile/profileService';
import { getSupabase } from '@/services/supabase/client';
import { createVehiclePhotoService } from '@/services/vehicles/vehiclePhotoService';
import { createVehicleService } from '@/services/vehicles/vehicleService';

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
      catalog: createCatalogService(client),
      vehicles: createVehicleService(client),
      vehiclePhotos: createVehiclePhotoService(client),
    };
  }, []);
}

export type AppServices = NonNullable<ReturnType<typeof useServices>>;

