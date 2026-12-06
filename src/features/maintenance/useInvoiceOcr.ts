import { useCallback, useEffect, useRef, useState } from 'react';

import { imageLimits } from '@/config/app';
import type { InvoiceDraft } from '@/domain/ocr/parseInvoice';
import { mergeDocuments, parseDocument, type DocumentDraft } from '@/domain/ocr/parseDocument';
import { errorMessage } from '@/services/errors';
import { type ImageSource, pickImage } from '@/services/image/pickImage';
import { prepareImageForUpload } from '@/services/image/prepareImageForUpload';
import type { ImageBytes } from '@/services/image/readImageBytes';
import { ocrProvider } from '@/services/ocr/provider';
import type { OcrProgress, OcrProviderId } from '@/services/ocr/types';

export type { ImageSource } from '@/services/image/pickImage';

export interface PickedImage {
  uri: string;
  bytes: ImageBytes;
}

/**
 * Abre a câmera ou a galeria e comprime a foto no aparelho (≤ 1600 px, ≤ 300 KB).
 * Chame direto do toque (o Safari do iPhone só abre o seletor assim). `onChosen`
 * avisa quando há uma foto escolhida: só a partir daí a tela deve ficar
 * "ocupada" (se o usuário fechar o seletor, nada fica preso).
 */
export async function pickCompressedImage(source: ImageSource, onChosen?: () => void): Promise<PickedImage | null> {
  const asset = await pickImage(source);
  if (!asset) return null;
  onChosen?.();
  const prepared = await prepareImageForUpload(asset.uri, asset.width, asset.height, {
    maxSidePx: imageLimits.maxSidePx,
    maxBytes: imageLimits.maxBytes,
  });
  return { uri: prepared.uri, bytes: { body: prepared.body, size: prepared.size } };
}

export type OcrStatus = 'idle' | 'preparing' | 'reading' | 'done' | 'failed';

export interface InvoiceOcrState {
  image: PickedImage | null;
  status: OcrStatus;
  progress: OcrProgress | null;
  draft: DocumentDraft | null;
  provider: OcrProviderId | null;
  seconds: number | null;
  error: string | null;
}

const initial: InvoiceOcrState = { image: null, status: 'idle', progress: null, draft: null, provider: null, seconds: null, error: null };

/**
 * Foto da nota + OCR no aparelho (seção 10.3). Nada vai para a nuvem; o
 * texto bruto fica só na memória desta tela. Falha na leitura nunca
 * bloqueia: a imagem continua anexada e o formulário segue manual.
 */
export function useInvoiceOcr(onRead: (draft: InvoiceDraft) => void) {
  const [state, setState] = useState<InvoiceOcrState>(initial);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;

  // Libera o leitor (worker WebAssembly na web) ao sair da tela.
  useEffect(() => () => void ocrProvider.dispose(), []);

  const read = useCallback(async (image: PickedImage) => {
    if (!ocrProvider.isAvailable()) {
      setState((s) => ({ ...s, status: 'failed', error: 'Leitura automática indisponível neste aparelho. Preencha os campos manualmente.' }));
      return;
    }
    setState((s) => ({ ...s, status: 'reading', progress: { stage: 'loading' }, error: null }));
    const started = Date.now();
    try {
      const ocr = await ocrProvider.recognize(image.uri, (progress) => setState((s) => ({ ...s, progress })));
      const draft = mergeDocuments((ocr.passes ?? [ocr.text]).map(parseDocument));
      setState((s) => ({ ...s, status: 'done', progress: null, draft, provider: ocr.provider, seconds: (Date.now() - started) / 1000 }));
      onReadRef.current(draft);
    } catch {
      setState((s) => ({
        ...s,
        status: 'failed',
        progress: null,
        error: 'Não foi possível ler a nota. A foto continua anexada; preencha os campos manualmente ou tente ler de novo.',
      }));
    }
  }, []);

  const pick = useCallback(
    async (source: ImageSource) => {
      setState((s) => ({ ...s, error: null }));
      try {
        const image = await pickCompressedImage(source, () => setState((s) => ({ ...s, status: 'preparing', error: null })));
        if (!image) return;
        setState({ ...initial, image, status: 'reading' });
        await read(image);
      } catch (error) {
        setState((s) => ({ ...s, status: s.image ? 'failed' : 'idle', error: errorMessage(error) }));
      }
    },
    [read],
  );

  const reprocess = useCallback(async () => {
    if (state.image) await read(state.image);
  }, [read, state.image]);

  const clear = useCallback(() => setState(initial), []);

  return { ...state, busy: state.status === 'preparing' || state.status === 'reading', pick, reprocess, clear };
}
