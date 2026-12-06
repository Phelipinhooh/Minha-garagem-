import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { useServices } from '@/features/services';
import type { ReminderInput } from '@/schemas/reminder';

export const reminderKeys = {
  all: (userId: string) => ['reminders', userId] as const,
  list: (userId: string, vehicleId?: string) => ['reminders', userId, 'list', vehicleId ?? 'all'] as const,
  detail: (userId: string, id: string) => ['reminders', userId, 'detail', id] as const,
};

function useUserId() {
  const { session } = useAuth();
  return session?.user.id ?? 'anon';
}

export function useReminders(vehicleId?: string) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: reminderKeys.list(userId, vehicleId),
    queryFn: () => services!.reminders.list(vehicleId),
    enabled: !!services && userId !== 'anon',
  });
}

export function useReminder(id: string | undefined) {
  const services = useServices();
  const userId = useUserId();
  return useQuery({
    queryKey: reminderKeys.detail(userId, id ?? ''),
    queryFn: () => services!.reminders.get(id!),
    enabled: !!services && !!id && userId !== 'anon',
  });
}

function useInvalidateReminders() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  const { all } = reminderKeys;
  // vehicles: a contagem de lembretes do detalhe do veículo vem de "dependentes"
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: all(userId) }), queryClient.invalidateQueries({ queryKey: ['vehicles', userId] })]);
}

export function useCreateReminder() {
  const services = useServices();
  const invalidate = useInvalidateReminders();
  return useMutation({ mutationFn: (input: ReminderInput) => services!.reminders.create(input), onSettled: invalidate });
}

export function useUpdateReminder(id: string) {
  const services = useServices();
  const invalidate = useInvalidateReminders();
  return useMutation({ mutationFn: (input: ReminderInput) => services!.reminders.update(id, input), onSettled: invalidate });
}

export function useCompleteReminder() {
  const services = useServices();
  const invalidate = useInvalidateReminders();
  return useMutation({ mutationFn: (id: string) => services!.reminders.complete(id), onSettled: invalidate });
}

export function useReopenReminder() {
  const services = useServices();
  const invalidate = useInvalidateReminders();
  return useMutation({ mutationFn: (id: string) => services!.reminders.reopen(id), onSettled: invalidate });
}

export function useDeleteReminder() {
  const services = useServices();
  const invalidate = useInvalidateReminders();
  return useMutation({ mutationFn: (id: string) => services!.reminders.remove(id), onSettled: invalidate });
}
