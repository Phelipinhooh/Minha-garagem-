/**
 * Estratégia de compressão no aparelho: passos de qualidade JPEG até caber
 * no limite. Pura e testável; quem executa é src/services/image.
 */
export const QUALITY_STEPS = [0.8, 0.7, 0.6, 0.5, 0.4] as const;

/** Lado maior reduzido para caber em maxSide, mantendo a proporção. */
export function resizeTarget(width: number, height: number, maxSide: number): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= maxSide) return null;
  return width >= height ? { width: maxSide } : { height: maxSide };
}

/**
 * Próxima qualidade a tentar, ou null se coube (ou acabaram os passos).
 * `index` é o passo que gerou `bytes`.
 */
export function nextQualityStep(bytes: number, maxBytes: number, index: number): number | null {
  if (bytes <= maxBytes) return null;
  return index + 1 < QUALITY_STEPS.length ? index + 1 : null;
}
