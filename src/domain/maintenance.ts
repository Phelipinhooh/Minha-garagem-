import { addDaysISO, addMonthsISO, formatIsoDateBR } from './dates';
import { formatKm } from './vehicle';

/** Regras puras de manutenção (seções 9 e 10). Sem acesso a banco ou UI. */

/** Nome da categoria do sistema que exige descrição livre (seção 9.3). */
export const OTHER_CATEGORY_NAME = 'Outros';

export type WarrantyType = 'none' | 'days' | 'months' | 'odometer' | 'date';

export const warrantyTypeLabels: Record<WarrantyType, string> = {
  none: 'Sem garantia',
  days: 'Dias',
  months: 'Meses',
  odometer: 'Km',
  date: 'Data',
};

export interface CategoryLike {
  name: string;
  isSystem: boolean;
}

export function isOtherCategory(category: CategoryLike | null | undefined): boolean {
  return !!category && category.isSystem && category.name === OTHER_CATEGORY_NAME;
}

/** "Troca de óleo" ou "Outros: Lavagem técnica". */
export function categoryLabel(categoryName: string | null | undefined, customType?: string | null): string {
  if (!categoryName) return '';
  return categoryName === OTHER_CATEGORY_NAME && customType ? `${categoryName}: ${customType}` : categoryName;
}

const brlFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 85.9 → "R$ 85,90" (espaço comum, não o espaço rígido do Intl). */
export function formatBRL(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return brlFormatter.format(value).replace(/ /g, ' ');
}

export const MAX_AMOUNT = 99_999_999.99;

/**
 * Valor digitado em reais → número. Aceita "85,90", "1.234,56", "85", "85.90"
 * e "R$ 85,90". Devolve undefined se não for um valor válido.
 */
export function parseMoneyInput(value: string): number | undefined {
  const clean = value.replace(/R\$/gi, '').replace(/\s/g, '');
  if (!clean) return undefined;
  let normalized: string;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(clean) || /^\d+(,\d{1,2})?$/.test(clean)) {
    normalized = clean.replace(/\./g, '').replace(',', '.');
  } else if (/^\d+\.\d{1,2}$/.test(clean)) {
    normalized = clean;
  } else {
    return undefined;
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 && n <= MAX_AMOUNT ? Math.round(n * 100) / 100 : undefined;
}

/** 85.9 → "85,90" (para preencher o campo de valor). */
export function moneyToInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return value.toFixed(2).replace('.', ',');
}

export interface WarrantyData {
  type: WarrantyType | null;
  days?: number | null;
  months?: number | null;
  odometer?: number | null;
  expirationDate?: string | null;
}

export interface WarrantyEnd {
  /** Data de vencimento (ISO), calculada ou informada. */
  date?: string;
  /** Km de vencimento: km da manutenção + km de garantia. */
  km?: number;
}

/** Vencimento da garantia calculado ou informado (seção 10.2). */
export function warrantyEnd(w: WarrantyData, maintenanceDate: string, maintenanceKm: number): WarrantyEnd {
  switch (w.type) {
    case 'days':
      return w.days ? { date: addDaysISO(maintenanceDate, w.days) } : {};
    case 'months':
      return w.months ? { date: addMonthsISO(maintenanceDate, w.months) } : {};
    case 'odometer':
      return w.odometer ? { km: maintenanceKm + w.odometer } : {};
    case 'date':
      return w.expirationDate ? { date: w.expirationDate } : {};
    default:
      return {};
  }
}

/** "Garantia até 14/06/2025", "Garantia até 36.000 km" ou "Sem garantia". */
export function warrantyLabel(w: WarrantyData, maintenanceDate: string, maintenanceKm: number): string {
  const end = warrantyEnd(w, maintenanceDate, maintenanceKm);
  if (end.date) return `Garantia até ${formatIsoDateBR(end.date)}`;
  if (end.km) return `Garantia até ${formatKm(end.km)}`;
  return 'Sem garantia';
}

/** Ordem do histórico: mais recente primeiro; no mesmo dia, maior km primeiro. */
export function compareMaintenanceDesc(
  a: { maintenanceDate: string; odometer: number },
  b: { maintenanceDate: string; odometer: number },
): number {
  if (a.maintenanceDate !== b.maintenanceDate) return a.maintenanceDate < b.maintenanceDate ? 1 : -1;
  return b.odometer - a.odometer;
}

/** "1 manutenção", "3 manutenções". */
export function maintenanceCountLabel(n: number): string {
  return n === 1 ? '1 manutenção' : `${n} manutenções`;
}
