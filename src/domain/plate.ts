/**
 * Placas brasileiras (seção 8.3). Mesmas regras de public.normalize_plate
 * e public.is_valid_plate no banco: a validação vale nas duas pontas.
 */
export const OLD_PLATE = /^[A-Z]{3}[0-9]{4}$/;
export const MERCOSUL_PLATE = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/;

export type PlateFormat = 'old' | 'mercosul';

/** Remove hífen e espaços, converte para maiúsculas; vazio vira null. */
export function normalizePlate(value: string | null | undefined): string | null {
  const normalized = (value ?? '').replace(/[\s-]/g, '').toUpperCase();
  return normalized.length > 0 ? normalized : null;
}

export function plateFormat(normalized: string): PlateFormat | null {
  if (OLD_PLATE.test(normalized)) return 'old';
  if (MERCOSUL_PLATE.test(normalized)) return 'mercosul';
  return null;
}

/** Placa vazia é válida (campo opcional); preenchida precisa de um dos formatos. */
export function isValidPlate(value: string | null | undefined): boolean {
  const normalized = normalizePlate(value);
  return normalized === null || plateFormat(normalized) !== null;
}

/** Exibição amigável: ABC-1234 (antiga) ou ABC1D23 (Mercosul). */
export function formatPlate(value: string | null | undefined): string {
  const normalized = normalizePlate(value);
  if (!normalized) return '';
  return plateFormat(normalized) === 'old' ? `${normalized.slice(0, 3)}-${normalized.slice(3)}` : normalized;
}
