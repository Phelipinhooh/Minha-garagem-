/**
 * Comprime a foto no aparelho antes do upload (plano, seção 10): lado maior
 * até maxSidePx e JPEG em passos de qualidade até caber em maxBytes. A
 * recodificação descarta os metadados EXIF (inclusive localização GPS).
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { QUALITY_STEPS, nextQualityStep, resizeTarget } from '@/domain/imageCompression';
import { AppError } from '@/services/errors';

import { readImageBytes, type ImageBytes } from './readImageBytes';

export interface UploadReadyImage extends ImageBytes {
  uri: string;
  width: number;
  height: number;
}

export async function prepareImageForUpload(
  uri: string,
  width: number,
  height: number,
  limits: { maxSidePx: number; maxBytes: number },
): Promise<UploadReadyImage> {
  const context = ImageManipulator.manipulate(uri);
  const target = resizeTarget(width, height, limits.maxSidePx);
  if (target) context.resize(target);
  const ref = await context.renderAsync();

  let index: number | null = 0;
  while (index !== null) {
    const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY_STEPS[index] });
    const bytes = await readImageBytes(saved.uri);
    if (bytes.size <= limits.maxBytes) return { ...bytes, uri: saved.uri, width: saved.width, height: saved.height };
    index = nextQualityStep(bytes.size, limits.maxBytes, index);
  }
  throw new AppError('Não foi possível reduzir a foto o suficiente. Tente outra imagem.', 'image_too_large');
}
