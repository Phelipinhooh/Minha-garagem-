/**
 * Contrato único de OCR, independente do provedor (ML Kit no Android,
 * Tesseract.js na web). Trocar o provedor não afeta o formulário, o parser
 * nem o banco. Nenhum provedor envia imagens para a nuvem.
 */
export type OcrProviderId = 'mlkit-on-device' | 'tesseractjs-on-device';

export interface OcrText {
  provider: OcrProviderId;
  text: string;
  lines: string[];
  /** Texto de cada passada do leitor (web: até 3 modos); o parser lê cada uma e funde por campo. */
  passes?: string[];
  durationMs: number;
}

export interface OcrProgress {
  stage: 'loading' | 'recognizing';
  /** 0..1 quando disponível */
  progress?: number;
}

export interface OcrProvider {
  readonly id: OcrProviderId;
  isAvailable(): boolean;
  recognize(imageUri: string, onProgress?: (p: OcrProgress) => void): Promise<OcrText>;
  /** Libera memória (worker WebAssembly etc.). */
  dispose(): Promise<void>;
}

export class OcrUnavailableError extends Error {
  constructor() {
    super('Leitura automática indisponível neste aparelho. Preencha os campos manualmente.');
    this.name = 'OcrUnavailableError';
  }
}
