import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { useServices } from '@/features/services';

export const profileKey = (userId: string) => ['profile', userId] as const;

export function useProfile() {
  const { session } = useAuth();
  const services = useServices();
  const userId = session?.user.id;
  return useQuery({
    queryKey: profileKey(userId ?? 'anon'),
    queryFn: () => services!.profile.getProfile(),
    enabled: !!userId && !!services,
  });
}

export function useUpdateProfileName() {
  const services = useServices();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fullName: string) => services!.profile.updateName(session!.user.id, fullName),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKey(session!.user.id) }),
  });
}

export function useSetNotifications() {
  const services = useServices();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => services!.profile.setNotificationsEnabled(session!.user.id, enabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKey(session!.user.id) }),
  });
}
