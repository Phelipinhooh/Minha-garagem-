import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { NOTIFICATION_HOUR, type PlannedNotification } from '@/domain/reminders';

import type { NotificationService, PermissionState } from './types';

export type { NotificationService, PermissionState } from './types';

const CHANNEL_ID = 'lembretes';
const NOTIFIED_KEY = 'minha-garagem:notified-reminders';
const PREFIX = 'reminder:';

// Com o app aberto, mostra o aviso em vez de engolir.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Lembretes de manutenção',
    // eslint-disable-next-line import/namespace -- enum reexportado pelo pacote
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

function toPermission(status: Notifications.NotificationPermissionsStatus): PermissionState {
  if (status.granted) return 'granted';
  // Recusado e sem poder perguntar de novo: só pelas configurações do aparelho.
  return status.status === 'denied' && !status.canAskAgain ? 'denied' : 'undetermined';
}

async function readNotified(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(NOTIFIED_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

const writeNotified = (ids: Set<string>) => AsyncStorage.setItem(NOTIFIED_KEY, JSON.stringify([...ids]));

/** AAAA-MM-DD + 09:00, no horário local do aparelho. */
function fireAt(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, NOTIFICATION_HOUR, 0, 0);
}

export const notificationService: NotificationService = {
  supported: true,

  async getPermission() {
    return toPermission(await Notifications.getPermissionsAsync());
  },

  async requestPermission() {
    await ensureChannel();
    return toPermission(await Notifications.requestPermissionsAsync());
  },

  getNotified: readNotified,

  async sync(plan: PlannedNotification[], knownReminderIds: ReadonlySet<string>) {
    await ensureChannel();
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const existing = new Set(scheduled.map((n) => n.identifier));
    const wanted = new Set(plan.filter((n) => n.fireDate).map((n) => n.id));

    // Sai do plano (concluído, excluído, editado, aviso desligado): cancela.
    for (const id of existing) {
      if (id.startsWith(PREFIX) && !wanted.has(id)) await Notifications.cancelScheduledNotificationAsync(id);
    }
    for (const n of plan) {
      const content = { title: n.title, body: n.body, data: { reminderId: n.reminderId } };
      if (n.fireDate) {
        // Reagendar com o mesmo ID substitui: a data pode ter mudado numa edição.
        await Notifications.cancelScheduledNotificationAsync(n.id);
        await Notifications.scheduleNotificationAsync({
          identifier: n.id,
          content,
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fireAt(n.fireDate), channelId: CHANNEL_ID },
        });
      }
    }

    // Avisos imediatos (km próximo/vencido, data já na janela): uma única vez por lembrete e nível.
    const notified = await readNotified();
    for (const n of plan) {
      if (n.fireDate || notified.has(n.id)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: `${n.id}:now`,
        content: { title: n.title, body: n.body, data: { reminderId: n.reminderId } },
        trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
      });
      notified.add(n.id);
    }
    // Marcas de lembretes que não existem mais saem, para um lembrete reaberto avisar de novo.
    for (const id of [...notified]) {
      const reminderId = id.split(':')[1];
      if (!reminderId || !knownReminderIds.has(reminderId)) notified.delete(id);
    }
    await writeNotified(notified);
  },

  async cancelAll() {
    await Notifications.cancelAllScheduledNotificationsAsync();
  },
};
