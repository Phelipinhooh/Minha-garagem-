/** Regras configuráveis centralizadas (ver Prompt Mestre, seção 12.3). */
export const reminderThresholds = {
  daysBeforeDue: 7,
  kmBeforeDue: 500,
} as const;

export const imageLimits = {
  maxSidePx: 1600,
  maxBytes: 300 * 1024,
  vehiclePhotoMaxSidePx: 1024,
  vehiclePhotoMaxBytes: 150 * 1024,
} as const;

export const ocrLimits = {
  /** Critério do spike da Etapa 1: tempo aceitável por foto no iPhone. */
  targetSecondsPerPhoto: 15,
} as const;

export const locale = {
  language: 'pt-BR',
  currency: 'BRL',
  defaultTimeZone: 'America/Sao_Paulo',
} as const;
