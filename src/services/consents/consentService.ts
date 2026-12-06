/**
 * Consentimentos (LGPD, seção 15.4). Registros só são inseridos: aceitar uma
 * versão nova ou revogar o marketing cria um novo registro; o histórico fica.
 * A data e hora gravadas são do servidor (default now() / gatilho).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { legalVersions } from '@/config/legal';
import type { ConsentState, ConsentType } from '@/domain/consents';
import { throwIfError } from '@/services/errors';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;

export interface ConsentRecord extends ConsentState {
  /** Ausente no estado atual (view); presente no histórico. */
  id?: string;
  consent_type: ConsentType;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export function createConsentService(client: Client) {
  async function insert(userId: string, type: ConsentType, version: string, accepted: boolean) {
    const now = new Date().toISOString();
    // accepted_at/revoked_at só marcam o estado; created_at (servidor) é a referência oficial.
    const { error } = await client.from('user_consents').insert({
      user_id: userId,
      consent_type: type,
      document_version: version,
      accepted,
      accepted_at: accepted ? now : null,
      revoked_at: accepted ? null : now,
    });
    throwIfError(error);
  }

  return {
    async current(): Promise<ConsentRecord[]> {
      const { data, error } = await client
        .from('current_user_consents')
        .select('consent_type, document_version, accepted, accepted_at, revoked_at, created_at');
      throwIfError(error);
      return (data ?? []) as ConsentRecord[];
    },

    async history(): Promise<ConsentRecord[]> {
      const { data, error } = await client
        .from('user_consents')
        .select('id, consent_type, document_version, accepted, accepted_at, revoked_at, created_at')
        .order('created_at', { ascending: false })
        .order('seq', { ascending: false });
      throwIfError(error);
      return (data ?? []) as ConsentRecord[];
    },

    /** Aceite das versões vigentes de Termos e Privacidade (portão de consentimento). */
    async acceptCurrentDocuments(userId: string): Promise<void> {
      await insert(userId, 'terms_of_use', legalVersions.termsOfUse, true);
      await insert(userId, 'privacy_policy', legalVersions.privacyPolicy, true);
    },

    /** Concede ou revoga o marketing (sempre um novo registro). */
    async setMarketing(userId: string, accepted: boolean): Promise<void> {
      await insert(userId, 'marketing', legalVersions.marketing, accepted);
    },
  };
}

export type ConsentService = ReturnType<typeof createConsentService>;
