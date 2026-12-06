import { grayToRgba, preprocessGray, rgbaToGray } from '@/domain/ocr/imageOps';

/** Lado maior usado no OCR: fotos pequenas são ampliadas, grandes reduzidas (memória do iPhone). */
const TARGET_SIDE = 2000;

export type OcrImageMode = 'gray' | 'binarized';

function loadImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Imagem inválida.'));
    img.src = uri;
  });
}

/**
 * Prepara a foto para o Tesseract.js, só no aparelho: respeita a orientação
 * EXIF (o navegador já aplica ao desenhar), amplia até ~2000 px com suavização
 * de alta qualidade e converte para tons de cinza; o modo 'binarized' também
 * normaliza fundo/sombra e binariza (Sauvola).
 */
export async function prepareForOcr(uri: string, mode: OcrImageMode): Promise<HTMLCanvasElement> {
  const img = await loadImage(uri);
  const scale = TARGET_SIDE / Math.max(img.naturalWidth, img.naturalHeight);
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas indisponível.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height);
  const gray = rgbaToGray(pixels.data);
  const out = mode === 'binarized' ? preprocessGray(gray, width, height, { binarize: true }) : gray;
  ctx.putImageData(new ImageData(grayToRgba(out), width, height), 0, 0);
  return canvas;
}
