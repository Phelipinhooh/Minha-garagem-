import type { Worker } from 'tesseract.js';

import type { OcrProgress, OcrProvider, OcrText } from './types';
import { OcrUnavailableError } from './types';

/**
 * Web/PWA (D15): Tesseract.js em WebAssembly, rodando no navegador do
 * próprio aparelho. Worker, núcleo e dados do português são servidos pelo
 * próprio site em /ocr (scripts/copy-ocr-assets.mjs): nada vai para a nuvem.
 */
let workerPromise: Promise<Worker> | null = null;
let progressListener: ((p: OcrProgress) => void) | undefined;

function assetBase(): string {
  return `${window.location.origin}/ocr`;
}

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM } = await import('tesseract.js');
      const base = assetBase();
      return createWorker('por', OEM.LSTM_ONLY, {
        workerPath: `${base}/worker.min.js`,
        corePath: `${base}/core`,
        langPath: `${base}/lang`,
        gzip: true,
        logger: (m: { status: string; progress: number }) => {
          if (!progressListener) return;
          progressListener({
            stage: m.status === 'recognizing text' ? 'recognizing' : 'loading',
            progress: m.progress,
          });
        },
      });
    })().catch((error: unknown) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

export const ocrProvider: OcrProvider = {
  id: 'tesseractjs-on-device',
  isAvailable() {
    return typeof window !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof Worker !== 'undefined';
  },
  async recognize(imageUri, onProgress): Promise<OcrText> {
    if (!this.isAvailable()) throw new OcrUnavailableError();
    const started = performance.now();
    progressListener = onProgress;
    try {
      const worker = await getWorker();
      const { data } = await worker.recognize(imageUri);
      const text = data.text ?? '';
      return {
        provider: 'tesseractjs-on-device',
        text,
        lines: text.split('\n').map((l) => l.trim()).filter(Boolean),
        durationMs: Math.round(performance.now() - started),
      };
    } finally {
      progressListener = undefined;
    }
  },
  async dispose() {
    if (!workerPromise) return;
    const pending = workerPromise;
    workerPromise = null;
    try {
      await (await pending).terminate();
    } catch {
      // worker já encerrado
    }
  },
};
