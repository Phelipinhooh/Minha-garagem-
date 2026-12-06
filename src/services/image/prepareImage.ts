import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { imageLimits } from '@/config/app';

export interface PreparedImage {
  uri: string;
  width: number;
  height: number;
}

/**
 * Reduz a imagem no aparelho antes do OCR/upload: lado maior até 1600 px,
 * JPEG comprimido. Funciona no Android e na web (canvas).
 * A compressão final para ≤ 300 KB do upload fica na Etapa 4/5.
 */
export async function prepareImageForOcr(uri: string, width: number, height: number): Promise<PreparedImage> {
  const maxSide = imageLimits.maxSidePx;
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > maxSide) {
    context.resize(width >= height ? { width: maxSide } : { height: maxSide });
  }
  const ref = await context.renderAsync();
  const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}
