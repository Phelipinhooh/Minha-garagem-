/**
 * Fotos de veículos no bucket privado `vehicle-photos`:
 * {user_id}/{vehicle_id}/{timestamp}.jpg, leitura por URL assinada.
 * Ordem anti-órfãos: envia o arquivo, grava o caminho no veículo e só
 * então apaga a foto anterior; se a gravação falhar, apaga o enviado.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError, throwIfError } from '@/services/errors';
import type { ImageBytes } from '@/services/image/readImageBytes';
import type { Database } from '@/types/database';

import { VEHICLE_PHOTOS_BUCKET } from './vehicleService';

type Client = SupabaseClient<Database>;

/** Validade das URLs assinadas (o app guarda em cache por menos tempo). */
export const SIGNED_URL_SECONDS = 60 * 60;

export function createVehiclePhotoService(client: Client) {
  const bucket = () => client.storage.from(VEHICLE_PHOTOS_BUCKET);

  async function currentUserId(): Promise<string> {
    const { data } = await client.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new AppError('Sua sessão expirou. Entre novamente.', 'session_not_found');
    return id;
  }

  return {
    /** Troca (ou define) a foto do veículo. Devolve o novo caminho. */
    async replace(vehicleId: string, image: ImageBytes, previousPath: string | null, now = Date.now()): Promise<string> {
      const userId = await currentUserId();
      const path = `${userId}/${vehicleId}/${now}.jpg`;
      const { error: uploadError } = await bucket().upload(path, image.body, {
        contentType: 'image/jpeg',
        upsert: false,
        cacheControl: '3600',
      });
      throwIfError(uploadError);

      const { data: updated, error: updateError } = await client
        .from('vehicles')
        .update({ photo_path: path })
        .eq('id', vehicleId)
        .select('id');
      if (updateError || updated?.length !== 1) {
        // Veículo inexistente ou de outra pessoa (a RLS não devolve erro, só 0 linhas).
        await bucket().remove([path]);
        throwIfError(updateError);
        throw new AppError('Veículo não encontrado.', 'vehicle_not_found');
      }
      if (previousPath && previousPath !== path) await bucket().remove([previousPath]);
      return path;
    },

    /** Remove a foto do veículo (o caminho sai antes do arquivo). */
    async remove(vehicleId: string, path: string): Promise<void> {
      const { data, error } = await client.from('vehicles').update({ photo_path: null }).eq('id', vehicleId).select('id');
      throwIfError(error);
      if (data?.length !== 1) throw new AppError('Veículo não encontrado.', 'vehicle_not_found');
      await bucket().remove([path]);
    },

    /** URLs assinadas em lote: { caminho: url }. Caminhos sem acesso ficam de fora. */
    async signedUrls(paths: string[]): Promise<Record<string, string>> {
      if (!paths.length) return {};
      const { data, error } = await bucket().createSignedUrls(paths, SIGNED_URL_SECONDS);
      throwIfError(error);
      const out: Record<string, string> = {};
      for (const item of data ?? []) if (item.path && item.signedUrl && !item.error) out[item.path] = item.signedUrl;
      return out;
    },
  };
}

export type VehiclePhotoService = ReturnType<typeof createVehiclePhotoService>;
