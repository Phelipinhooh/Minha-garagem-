import { Platform } from 'react-native';

import type { OcrProvider, OcrText } from './types';
import { OcrUnavailableError } from './types';

/**
 * Android: Google ML Kit (módulo Expo local em modules/mlkit-ocr), modelo
 * latino via Google Play Services, tudo no aparelho. Requer Development
 * Build (não funciona no Expo Go). iOS nativo fica para depois: cai no
 * preenchimento manual.
 */
type MlkitModule = typeof import('mlkit-ocr').default;

let cached: MlkitModule | null | undefined;

function loadModule(): MlkitModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = Platform.OS === 'android' ? (require('mlkit-ocr').default as MlkitModule) : null;
  } catch {
    cached = null;
  }
  return cached;
}

export const ocrProvider: OcrProvider = {
  id: 'mlkit-on-device',
  isAvailable() {
    return loadModule() !== null;
  },
  async recognize(imageUri, onProgress): Promise<OcrText> {
    const mod = loadModule();
    if (!mod) throw new OcrUnavailableError();
    const started = Date.now();
    onProgress?.({ stage: 'recognizing' });
    const result = await mod.recognizeAsync(imageUri);
    return {
      provider: 'mlkit-on-device',
      text: result.text,
      lines: result.lines.map((l) => l.trim()).filter(Boolean),
      durationMs: Date.now() - started,
    };
  },
  async dispose() {
    // O reconhecedor nativo é liberado pelo próprio módulo.
  },
};
