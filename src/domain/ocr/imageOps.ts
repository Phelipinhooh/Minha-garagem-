/**
 * Pré-processamento de imagem para OCR, puro e sem dependências (testável e
 * usado igual no navegador, via canvas, e no script de calibragem). Opera em
 * tons de cinza (1 byte por pixel). Tudo local: nada sai do aparelho.
 */
export interface PreprocessOptions {
  /** Binarização adaptativa (Sauvola) depois de normalizar o fundo. */
  binarize?: boolean;
  /** Janela da média de fundo, em fração do maior lado (padrão 1/20). */
  backgroundWindow?: number;
}

/** RGBA (canvas) → tons de cinza por luminância. */
export function rgbaToGray(rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
  const gray = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    gray[i] = (rgba[j]! * 299 + rgba[j + 1]! * 587 + rgba[j + 2]! * 114) / 1000;
  }
  return gray;
}

/** Tons de cinza → RGBA opaco (para devolver ao canvas). */
export function grayToRgba(gray: Uint8Array): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(gray.length * 4));
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    out[j] = out[j + 1] = out[j + 2] = gray[i]!;
    out[j + 3] = 255;
  }
  return out;
}

/** Imagem integral (soma) com uma linha e coluna extras de zeros. */
function integral(gray: Uint8Array, w: number, h: number, squared: boolean): Float64Array {
  const stride = w + 1;
  const out = new Float64Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const v = gray[y * w + x]!;
      row += squared ? v * v : v;
      out[(y + 1) * stride + x + 1] = out[y * stride + x + 1]! + row;
    }
  }
  return out;
}

function boxSum(ii: Float64Array, w: number, x0: number, y0: number, x1: number, y1: number): number {
  const s = w + 1;
  return ii[y1 * s + x1]! - ii[y0 * s + x1]! - ii[y1 * s + x0]! + ii[y0 * s + x0]!;
}

/** Divide a imagem pelo fundo estimado: tira sombra e fundo colorido/amarelado. */
export function normalizeBackground(gray: Uint8Array, w: number, h: number, windowFraction = 1 / 20): Uint8Array {
  const half = Math.max(8, Math.round(Math.max(w, h) * windowFraction));
  const ii = integral(gray, w, h, false);
  const out = new Uint8Array(gray.length);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(h, y + half + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(w, x + half + 1);
      const mean = boxSum(ii, w, x0, y0, x1, y1) / ((x1 - x0) * (y1 - y0));
      const v = (gray[y * w + x]! / Math.max(mean, 1)) * 235;
      out[y * w + x] = v > 255 ? 255 : v;
    }
  }
  return out;
}

/** Estica o contraste entre os percentis 1 e 99. */
export function stretchContrast(gray: Uint8Array): Uint8Array {
  const hist = new Uint32Array(256);
  for (const v of gray) hist[v]!++;
  const cut = gray.length * 0.01;
  let acc = 0;
  let lo = 0;
  for (; lo < 255; lo++) {
    acc += hist[lo]!;
    if (acc > cut) break;
  }
  acc = 0;
  let hi = 255;
  for (; hi > 0; hi--) {
    acc += hist[hi]!;
    if (acc > cut) break;
  }
  if (hi - lo < 16) return gray;
  const out = new Uint8Array(gray.length);
  const scale = 255 / (hi - lo);
  for (let i = 0; i < gray.length; i++) {
    const v = (gray[i]! - lo) * scale;
    out[i] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  return out;
}

/** Binarização adaptativa de Sauvola (limiar local por média e desvio). */
export function sauvola(gray: Uint8Array, w: number, h: number, windowSize = 31, k = 0.2): Uint8Array {
  const half = windowSize >> 1;
  const sum = integral(gray, w, h, false);
  const sq = integral(gray, w, h, true);
  const out = new Uint8Array(gray.length);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(h, y + half + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(w, x + half + 1);
      const area = (x1 - x0) * (y1 - y0);
      const mean = boxSum(sum, w, x0, y0, x1, y1) / area;
      const variance = Math.max(0, boxSum(sq, w, x0, y0, x1, y1) / area - mean * mean);
      const threshold = mean * (1 + k * (Math.sqrt(variance) / 128 - 1));
      out[y * w + x] = gray[y * w + x]! > threshold ? 255 : 0;
    }
  }
  return out;
}

/** Cadeia completa: fundo → contraste → (opcional) binarização. */
export function preprocessGray(gray: Uint8Array, w: number, h: number, options: PreprocessOptions = {}): Uint8Array {
  const flat = stretchContrast(normalizeBackground(gray, w, h, options.backgroundWindow));
  return options.binarize ? sauvola(flat, w, h, Math.max(15, Math.round(Math.max(w, h) / 60) | 1)) : flat;
}
