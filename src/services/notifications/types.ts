import type { PlannedNotification } from '@/domain/reminders';

/** Estado da permissão de notificações no aparelho. `unsupported`: web/PWA nesta fase. */
export type PermissionState = 'unsupported' | 'undetermined' | 'granted' | 'denied';

/**
 * Notificações LOCAIS (seção 12.4), sem push remoto. Mesma interface no
 * Android (expo-notifications) e na web (sem notificações no PWA do iPhone).
 */
export interface NotificationService {
  readonly supported: boolean;
  getPermission(): Promise<PermissionState>;
  /** Só chame depois de explicar o benefício ao usuário. */
  requestPermission(): Promise<PermissionState>;
  /** Avisos imediatos já emitidos (um por lembrete e nível). */
  getNotified(): Promise<Set<string>>;
  /**
   * Reconcilia o que está agendado com o plano: agenda o que falta (ID
   * determinístico, sem duplicar), cancela o que saiu do plano e emite os
   * avisos imediatos uma única vez. `knownReminderIds` limpa marcas antigas.
   */
  sync(plan: PlannedNotification[], knownReminderIds: ReadonlySet<string>): Promise<void>;
  cancelAll(): Promise<void>;
}
