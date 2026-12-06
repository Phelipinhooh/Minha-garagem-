import type { NotificationService } from './types';

export type { NotificationService, PermissionState } from './types';

/** Web/PWA: sem notificações nesta fase (o iOS não entrega); os lembretes ficam visíveis dentro do app. */
export const notificationService: NotificationService = {
  supported: false,
  async getPermission() {
    return 'unsupported';
  },
  async requestPermission() {
    return 'unsupported';
  },
  async getNotified() {
    return new Set();
  },
  async sync() {},
  async cancelAll() {},
};
