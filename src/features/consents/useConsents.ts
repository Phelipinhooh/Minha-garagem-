import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { legalVersions } from '@/config/legal';
import { needsConsentUpdate } from '@/domain/consents';
import { useAuth } from '@/features/auth/AuthProvider';
import { useServices } from '@/features/services';

export const consentKeys = {
  current: (userId: string) => ['consents', userId, 'current'] as const,
  history: (userId: string) => ['consents', userId, 'history'] as const,
};

export function useCurrentConsents() {
  const { session } = useAuth();
  const services = useServices();
  const userId = session?.user.id;
  return useQuery({
    queryKey: consentKeys.current(userId ?? 'anon'),
    queryFn: () => services!.consents.current(),
    enabled: !!userId && !!services,
  });
}

export function useConsentHistory() {
  const { session } = useAuth();
  const services = useServices();
  const userId = session?.user.id;
  return useQuery({
    queryKey: consentKeys.history(userId ?? 'anon'),
    queryFn: () => services!.consents.history(),
    enabled: !!userId && !!services,
  });
}

/**
 * Portão de consentimento: logado sem aceite das versões vigentes de Termos
 * e Privacidade. Em falha de rede o portão não bloqueia (os aceites foram
 * gravados no cadastro); ele é reavaliado na próxima consulta.
 */
export function useConsentGate(): { loading: boolean; needsUpdate: boolean } {
  const { status, previewMode } = useAuth();
  const query = useCurrentConsents();
  if (previewMode || status !== 'signedIn') return { loading: false, needsUpdate: false };
  if (query.isPending && query.fetchStatus !== 'idle') return { loading: true, needsUpdate: false };
  if (!query.data) return { loading: false, needsUpdate: false };
  return {
    loading: false,
    needsUpdate: needsConsentUpdate(query.data, {
      termsOfUse: legalVersions.termsOfUse,
      privacyPolicy: legalVersions.privacyPolicy,
    }),
  };
}

function useInvalidateConsents() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  return () => queryClient.invalidateQueries({ queryKey: ['consents', session?.user.id] });
}

export function useAcceptCurrentDocuments() {
  const services = useServices();
  const { session } = useAuth();
  const invalidate = useInvalidateConsents();
  return useMutation({
    mutationFn: () => services!.consents.acceptCurrentDocuments(session!.user.id),
    onSuccess: invalidate,
  });
}

export function useSetMarketing() {
  const services = useServices();
  const { session } = useAuth();
  const invalidate = useInvalidateConsents();
  return useMutation({
    mutationFn: (accepted: boolean) => services!.consents.setMarketing(session!.user.id, accepted),
    onSuccess: invalidate,
  });
}
