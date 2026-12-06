import { formatIsoDateBR, isIsoDate } from './dates';

/** Filtros do histórico de manutenções (seção 11.2). Todos opcionais e combináveis. */
export interface HistoryFilters {
  categoryId?: string;
  /** Período inicial, inclusive (AAAA-MM-DD). */
  from?: string;
  /** Período final, inclusive (AAAA-MM-DD). */
  to?: string;
}

/** Remove campos vazios, para comparar e montar chaves de cache estáveis. */
export function normalizeFilters(f: HistoryFilters): HistoryFilters {
  const out: HistoryFilters = {};
  if (f.categoryId) out.categoryId = f.categoryId;
  if (f.from) out.from = f.from;
  if (f.to) out.to = f.to;
  return out;
}

export function hasActiveFilters(f: HistoryFilters): boolean {
  return Boolean(f.categoryId || f.from || f.to);
}

/** Mensagem de erro dos filtros, ou null se estiverem válidos. */
export function validateFilters(f: HistoryFilters): string | null {
  if (f.from && !isIsoDate(f.from)) return 'Período inicial inválido.';
  if (f.to && !isIsoDate(f.to)) return 'Período final inválido.';
  if (f.from && f.to && f.from > f.to) return 'O período inicial precisa ser anterior ou igual ao final.';
  return null;
}

/** "Freios · 01/01/2025 a 31/03/2025", "a partir de 01/01/2025", "até 31/03/2025". */
export function filtersSummary(f: HistoryFilters, categoryName?: string | null): string {
  const parts: string[] = [];
  if (f.categoryId) parts.push(categoryName || 'Tipo selecionado');
  if (f.from && f.to) parts.push(`${formatIsoDateBR(f.from)} a ${formatIsoDateBR(f.to)}`);
  else if (f.from) parts.push(`a partir de ${formatIsoDateBR(f.from)}`);
  else if (f.to) parts.push(`até ${formatIsoDateBR(f.to)}`);
  return parts.join(' · ');
}

/** "3 manutenções" ou, com filtro, "2 de 5 manutenções". */
export function historyCountLabel(shown: number, total: number | undefined, filtered: boolean): string {
  const noun = (n: number) => (n === 1 ? 'manutenção' : 'manutenções');
  if (!filtered || total === undefined) return `${shown} ${noun(shown)}`;
  return `${shown} de ${total} ${noun(total)}`;
}

export type ReadingSource = 'vehicle_registration' | 'maintenance' | 'retroactive_maintenance' | 'manual_update' | 'odometer_ocr';

export const readingSourceLabels: Record<ReadingSource, string> = {
  vehicle_registration: 'Cadastro do veículo',
  maintenance: 'Manutenção',
  retroactive_maintenance: 'Manutenção anterior ao cadastro',
  manual_update: 'Atualização manual',
  odometer_ocr: 'Foto do painel',
};

export function readingSourceLabel(source: string): string {
  return readingSourceLabels[source as ReadingSource] ?? 'Leitura';
}

export interface ReadingLike {
  id: string;
  readingDate: string;
  createdAt: string;
  odometer: number;
}

/** Ordem das leituras como o banco a entende: data, depois registro, depois km. */
export function compareReadings(a: ReadingLike, b: ReadingLike): number {
  if (a.readingDate !== b.readingDate) return a.readingDate < b.readingDate ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.odometer - b.odometer;
}

/**
 * Limites aceitos para corrigir uma leitura (só para orientar o usuário; o
 * banco, em odometer_bounds, decide). Espelha a regra: leituras de dias
 * anteriores e as do mesmo dia registradas antes dão o mínimo; as de dias
 * posteriores e as do mesmo dia registradas depois dão o máximo.
 */
export function correctionBounds(readings: ReadingLike[], readingId: string): { min?: number; max?: number } {
  const target = readings.find((r) => r.id === readingId);
  if (!target) return {};
  let min: number | undefined;
  let max: number | undefined;
  for (const r of readings) {
    if (r.id === readingId) continue;
    const before =
      r.readingDate < target.readingDate ||
      (r.readingDate === target.readingDate &&
        (r.createdAt < target.createdAt || (r.createdAt === target.createdAt && r.odometer < target.odometer)));
    if (before) min = min === undefined ? r.odometer : Math.max(min, r.odometer);
    else max = max === undefined ? r.odometer : Math.min(max, r.odometer);
  }
  return { min, max };
}
