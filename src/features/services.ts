import { useMemo } from 'react';

import { createAuthService } from '@/services/auth/authService';
import { createCatalogService } from '@/services/catalog/catalogService';
import { createConsentService } from '@/services/consents/consentService';
import { createExportService } from '@/services/export/exportService';
import { createAttachmentService } from '@/services/maintenance/attachmentService';
import { createCategoryService } from '@/services/maintenance/categoryService';
import { createMaintenanceService } from '@/services/maintenance/maintenanceService';
import { createOdometerService } from '@/services/odometer/odometerService';
import { createReminderService } from '@/services/reminders/reminderService';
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
      categories: createCategoryService(client),
      maintenances: createMaintenanceService(client),
      attachments: createAttachmentService(client),
      odometer: createOdometerService(client),
      reminders: createReminderService(client),
    };
  }, []);
}

export type AppServices = NonNullable<ReturnType<typeof useServices>>;

