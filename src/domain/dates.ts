/** Formatação de datas em pt-BR, no fuso de referência do app (America/Sao_Paulo). */
const TIME_ZONE = 'America/Sao_Paulo';

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function parse(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "06/12/2026"; vazio se a data for inválida. */
export function formatDateBR(value: string | Date | null | undefined): string {
  const date = parse(value);
  return date ? dateFormatter.format(date) : '';
}

/** "06/12/2026, 14:30"; vazio se a data for inválida. */
export function formatDateTimeBR(value: string | Date | null | undefined): string {
  const date = parse(value);
  return date ? dateTimeFormatter.format(date) : '';
}

const isoDayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Data de hoje (AAAA-MM-DD) no fuso de referência, igual à app_today() do banco. */
export function todayISO(now: Date = new Date()): string {
  return isoDayFormatter.format(now);
}

/** "AAAA-MM-DD" válida (calendário real, sem 31/02). */
export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Data sem horário ("2025-03-14") → "14/03/2025". Não passa por Date com
 * fuso: evita mostrar o dia anterior em UTC-3.
 */
export function formatIsoDateBR(value: string | null | undefined): string {
  if (!isIsoDate(value)) return '';
  const [y, m, d] = value.split('-');
  return `${d}/${m}/${y}`;
}

/** "14/03/2025" → "2025-03-14"; undefined se inválida. */
export function parseDateBR(value: string): string | undefined {
  const m = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return undefined;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return isIsoDate(iso) ? iso : undefined;
}

/** Soma dias a uma data ISO. */
export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Soma meses a uma data ISO; dia que não existe vira o último do mês (31/01 + 1 → 28/02). */
export function addMonthsISO(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}
