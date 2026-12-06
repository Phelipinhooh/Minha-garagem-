/**
 * Foto da nota fiscal no bucket privado `maintenance-attachments`:
 * {user_id}/{maintenance_id}/nota-{timestamp}.jpg, leitura por URL assinada.
 *
 * Ordem anti-órfãos (seção 10.7): a manutenção já existe; envia o arquivo,
 * registra o anexo (RPC atômica que troca o anterior) e só então apaga o
 * arquivo anterior. Se o registro falhar, o arquivo enviado é apagado.
 *
 * Resultado do OCR: só os campos sugeridos e revisados, nunca o texto bruto.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import type { OcrProviderId } from '@/services/ocr/types';
import { AppError, throwIfError } from '@/services/errors';
import type { ImageBytes } from '@/services/image/readImageBytes';
import { SIGNED_URL_SECONDS } from '@/services/vehicles/vehiclePhotoService';
import { MAINTENANCE_ATTACHMENTS_BUCKET } from '@/services/vehicles/vehicleService';
import type { Database, Json } from '@/types/database';

type Client = SupabaseClient<Database>;

export function createAttachmentService(client: Client) {
  const bucket = () => client.storage.from(MAINTENANCE_ATTACHMENTS_BUCKET);

  async function currentUserId(): Promise<string> {
    const { data } = await client.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new AppError('Sua sessão expirou. Entre novamente.', 'session_not_found');
    return id;
  }

  return {
    /** Anexa (ou troca) a foto da nota. Devolve o id do anexo e o caminho. */
    async replaceInvoice(maintenanceId: string, image: ImageBytes, now = Date.now()): Promise<{ attachmentId: string; path: string }> {
      const userId = await currentUserId();
      const fileName = `nota-${now}.jpg`;
      const path = `${userId}/${maintenanceId}/${fileName}`;
      const { error: uploadError } = await bucket().upload(path, image.body, {
        contentType: 'image/jpeg',
        upsert: false,
        cacheControl: '3600',
      });
      throwIfError(uploadError);

      const { data, error } = await client.rpc('replace_maintenance_attachment', {
        p_maintenance_id: maintenanceId,
        p_document_type: 'invoice',
        p_file_name: fileName,
        p_file_size: image.size,
      });
      if (error) {
        await bucket().remove([path]);
        throwIfError(error);
      }
      const r = data as { attachment_id: string; file_path: string; previous_path: string | null };
      if (r.previous_path && r.previous_path !== path) await bucket().remove([r.previous_path]);
      return { attachmentId: r.attachment_id, path: r.file_path };
    },

    /** Remove a foto da nota (o registro sai antes do arquivo). */
    async removeInvoice(attachmentId: string, path: string): Promise<void> {
      const { data, error } = await client.from('maintenance_attachments').delete().eq('id', attachmentId).select('id');
      throwIfError(error);
      if (data?.length !== 1) throw new AppError('Anexo não encontrado.', 'attachment_not_found');
      await bucket().remove([path]);
    },

    async signedUrl(path: string): Promise<string | null> {
      const { data, error } = await bucket().createSignedUrl(path, SIGNED_URL_SECONDS);
      if (error) return null;
      return data?.signedUrl ?? null;
    },

    /** Guarda só os campos que o OCR sugeriu e o usuário revisou. */
    async saveOcrResult(params: {
      maintenanceId: string;
      attachmentId: string | null;
      provider: OcrProviderId;
      extractedData: Record<string, unknown>;
    }): Promise<void> {
      const userId = await currentUserId();
      const { error } = await client.from('maintenance_ocr_results').insert({
        user_id: userId,
        maintenance_id: params.maintenanceId,
        attachment_id: params.attachmentId,
        provider: params.provider,
        extracted_data: params.extractedData as NonNullable<Json>,
        reviewed_by_user: true,
      });
      throwIfError(error);
    },
  };
}

export type AttachmentService = ReturnType<typeof createAttachmentService>;
