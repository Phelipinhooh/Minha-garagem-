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
