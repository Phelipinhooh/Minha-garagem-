import type { PSM, Worker } from 'tesseract.js';

import { mergeDocuments, parseDocument } from '@/domain/ocr/parseDocument';

import type { OcrProgress, OcrProvider, OcrText } from './types';
import { prepareForOcr, type OcrImageMode } from './preprocess.web';
import { OcrUnavailableError } from './types';

/**
 * Web/PWA (D15): Tesseract.js em WebAssembly, rodando no navegador do
 * próprio aparelho. Worker, núcleo e dados do português são servidos pelo
 * próprio site em /ocr (scripts/copy-ocr-assets.mjs): nada vai para a nuvem.
 */
/** PSM do Tesseract: 3 = automático, 6 = bloco único, 11 = texto esparso. */
const PASSES: { psm: PSM; image: OcrImageMode }[] = [
  { psm: '3' as PSM, image: 'gray' },
  { psm: '6' as PSM, image: 'gray' },
  { psm: '11' as PSM, image: 'binarized' },
];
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
      // Passadas em modos diferentes erram em lugares diferentes (medido com cupons
      // reais de baixa resolução): para quando data, total e emitente já foram lidos.
      const passes: string[] = [];
      for (const pass of PASSES) {
        const image = await prepareForOcr(imageUri, pass.image);
        // DPI fixo: o canvas não traz metadado e o Tesseract avisaria no console ao estimar.
        await worker.setParameters({ tessedit_pageseg_mode: pass.psm, user_defined_dpi: '300' });
        const { data } = await worker.recognize(image);
        passes.push(data.text ?? '');
        const merged = mergeDocuments(passes.map(parseDocument));
        if (merged.date && merged.totalAmount !== undefined && merged.issuerName) break;
      }
      const text = passes.join('\n');
      return {
        provider: 'tesseractjs-on-device',
        text,
        passes,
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
