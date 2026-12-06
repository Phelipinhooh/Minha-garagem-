import * as ImagePicker from 'expo-image-picker';

import { AppError } from '@/services/errors';

export type ImageSource = 'camera' | 'library';

/** Foto escolhida, ainda sem compressão. */
export interface PickedRawImage {
  uri: string;
  width: number;
  height: number;
}

/**
 * Abre a câmera ou a galeria (Android). Devolve null se o usuário cancelar.
 * Chame direto do toque do botão, antes de qualquer outro `await`.
 */
export async function pickImage(source: ImageSource): Promise<PickedRawImage | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new AppError('Sem permissão para usar a câmera. Você pode escolher uma foto da galeria.', 'camera_denied');
    }
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const picked = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = picked.canceled ? undefined : picked.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}
