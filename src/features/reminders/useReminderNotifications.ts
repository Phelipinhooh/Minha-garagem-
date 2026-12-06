import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayISO } from '@/domain/dates';
import { plannedNotifications, type ReminderLike } from '@/domain/reminders';
import { useProfile } from '@/features/profile/useProfile';
import { useReminders } from '@/features/reminders/useReminders';
import { useVehicles } from '@/features/vehicles/useVehicles';
import { notificationService, type PermissionState } from '@/services/notifications';

// Uma sincronização por vez no app inteiro (layout e tela de lembretes usam o hook).
let syncing = false;

/**
 * Notificações locais dos lembretes: reconcilia o que está agendado com o
 * plano sempre que os dados mudam, ao abrir o app e ao voltar ao primeiro
 * plano (é aí que os lembretes por km são reavaliados). Preferência desligada
 * no Perfil ou sem permissão: cancela tudo. Na web não faz nada.
 */
export function useReminderNotifications() {
  const reminders = useReminders();
  const vehicles = useVehicles();
  const profile = useProfile();
  const [permission, setPermission] = useState<PermissionState>('unsupported');
  const queryClient = useQueryClient();

  const reminderData = reminders.data;
  const vehicleData = vehicles.data;
  const enabled = profile.data?.notificationsEnabled;

  const sync = useCallback(async () => {
    if (!notificationService.supported || syncing || !reminderData || !vehicleData || enabled === undefined) return;
    syncing = true;
    try {
      const state = await notificationService.getPermission();
      setPermission(state);
      if (!enabled || state !== 'granted') {
        await notificationService.cancelAll();
        return;
      }
      const today = todayISO();
      const km = new Map(vehicleData.map((v) => [v.id, v.currentOdometer]));
      const notified = await notificationService.getNotified();
      const plan = reminderData.flatMap((r) =>
        plannedNotifications(r as ReminderLike, { today, currentOdometer: km.get(r.vehicleId) ?? 0 }, notified),
      );
      await notificationService.sync(plan, new Set(reminderData.map((r) => r.id)));
    } finally {
      syncing = false;
    }
  }, [reminderData, vehicleData, enabled]);

  useEffect(() => {
    void sync();
  }, [sync]);

  // Ao voltar ao primeiro plano: dados novos (km pode ter mudado) e permissão (pode ter sido alterada nas configurações).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      void queryClient.invalidateQueries({ queryKey: ['reminders'] });
      void queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      void sync();
    });
    return () => sub.remove();
  }, [queryClient, sync]);

  const requestPermission = useCallback(async () => {
    const state = await notificationService.requestPermission();
    setPermission(state);
    await sync();
    return state;
  }, [sync]);

  return { permission, supported: notificationService.supported, notificationsEnabled: enabled, requestPermission };
}
