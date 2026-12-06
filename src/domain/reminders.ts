import { reminderThresholds } from '@/config/app';

import { addDaysISO, formatIsoDateBR } from './dates';

/**
 * Lembretes simples (seção 12): status calculado a partir da data prevista e
 * do hodômetro atual, e plano de notificações locais com IDs determinísticos
 * (recalcular nunca duplica). Funções puras; os limites vêm da configuração.
 */
export type ReminderState = 'ok' | 'soon' | 'overdue' | 'completed';

export interface ReminderLike {
  id: string;
  status: 'active' | 'completed' | 'cancelled';
  description: string;
  targetDate: string | null;
  targetOdometer: number | null;
  notificationEnabled: boolean;
}

export interface ReminderContext {
  /** Hoje, AAAA-MM-DD, no fuso de apresentação. */
  today: string;
  currentOdometer: number;
}

export const reminderStateLabels: Record<ReminderState, string> = {
  ok: 'Em dia',
  soon: 'Próximo do vencimento',
  overdue: 'Vencido',
  completed: 'Concluído',
};

const RANK: Record<ReminderState, number> = { overdue: 0, soon: 1, ok: 2, completed: 3 };

function daysBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = toIso.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Dias até a data prevista (negativo = atrasado) e km restantes (negativo = ultrapassado). */
export function reminderProgress(r: Pick<ReminderLike, 'targetDate' | 'targetOdometer'>, ctx: ReminderContext) {
  return {
    daysLeft: r.targetDate ? daysBetween(ctx.today, r.targetDate) : null,
    kmLeft: r.targetOdometer !== null ? r.targetOdometer - ctx.currentOdometer : null,
  };
}

/** Com data e km juntos, vale o pior dos dois critérios. */
export function reminderState(r: ReminderLike, ctx: ReminderContext): ReminderState {
  if (r.status === 'completed') return 'completed';
  const { daysLeft, kmLeft } = reminderProgress(r, ctx);
  const overdue = (daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft <= 0);
  if (overdue) return 'overdue';
  const soon = (daysLeft !== null && daysLeft <= reminderThresholds.daysBeforeDue) || (kmLeft !== null && kmLeft <= reminderThresholds.kmBeforeDue);
  return soon ? 'soon' : 'ok';
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const kmText = (n: number) => `${n.toLocaleString('pt-BR')} km`;

/** Frases curtas para a lista ("Faltam 5 dias", "Vencido há 2 dias", "Faltam 320 km"). */
export function reminderDetails(r: ReminderLike, ctx: ReminderContext): string[] {
  const { daysLeft, kmLeft } = reminderProgress(r, ctx);
  const out: string[] = [];
  if (r.targetDate && daysLeft !== null) {
    const when = `Previsto para ${formatIsoDateBR(r.targetDate)}`;
    if (r.status === 'completed') out.push(when);
    else if (daysLeft < 0) out.push(`${when} · vencido há ${plural(-daysLeft, 'dia', 'dias')}`);
    else if (daysLeft === 0) out.push(`${when} · é hoje`);
    else out.push(`${when} · faltam ${plural(daysLeft, 'dia', 'dias')}`);
  }
  if (r.targetOdometer !== null && kmLeft !== null) {
    const at = `Previsto aos ${kmText(r.targetOdometer)}`;
    if (r.status === 'completed') out.push(at);
    else if (kmLeft <= 0) out.push(`${at} · ultrapassado em ${kmText(-kmLeft)}`);
    else out.push(`${at} · faltam ${kmText(kmLeft)}`);
  }
  return out;
}

/** Vencidos, próximos, em dia, concluídos; dentro de cada grupo o mais urgente primeiro. */
export function compareReminders(a: ReminderLike, b: ReminderLike, ctx: ReminderContext): number {
  const sa = reminderState(a, ctx);
  const sb = reminderState(b, ctx);
  if (sa !== sb) return RANK[sa] - RANK[sb];
  const da = reminderProgress(a, ctx).daysLeft ?? Number.POSITIVE_INFINITY;
  const db = reminderProgress(b, ctx).daysLeft ?? Number.POSITIVE_INFINITY;
  if (da !== db) return da - db;
  const ka = reminderProgress(a, ctx).kmLeft ?? Number.POSITIVE_INFINITY;
  const kb = reminderProgress(b, ctx).kmLeft ?? Number.POSITIVE_INFINITY;
  return ka - kb || a.description.localeCompare(b.description, 'pt-BR');
}

export type NotificationKind = 'soon' | 'due';

export interface PlannedNotification {
  /** Determinístico: reagendar o mesmo lembrete nunca cria duas notificações. */
  id: string;
  reminderId: string;
  kind: NotificationKind;
  /** Quando disparar (data local AAAA-MM-DD + hora); null = avisar agora, uma única vez. */
  fireDate: string | null;
  title: string;
  body: string;
}

export const NOTIFICATION_HOUR = 9;

export const notificationId = (reminderId: string, kind: NotificationKind) => `reminder:${reminderId}:${kind}`;

const texts: Record<NotificationKind, { title: string; body: (what: string) => string }> = {
  soon: { title: 'Manutenção chegando', body: (w) => `Está chegando a hora da próxima manutenção do seu veículo: ${w}.` },
  due: { title: 'Manutenção vencida', body: (w) => `Sua manutenção está vencida (${w}). Não deixe seu veículo parar!` },
};

/**
 * Notificações desejadas para um lembrete.
 * - Data: aviso N dias antes e no dia (09:00), só no futuro.
 * - Km: não dá para agendar o futuro; avisa uma vez por nível quando o status
 *   passa a "próximo"/"vencido" (`fireDate: null`), ao abrir o app ou atualizar o km.
 * `alreadyNotified` guarda os avisos imediatos já emitidos (marca local).
 */
export function plannedNotifications(r: ReminderLike, ctx: ReminderContext, alreadyNotified: ReadonlySet<string> = new Set()): PlannedNotification[] {
  if (r.status !== 'active' || !r.notificationEnabled) return [];
  const out: PlannedNotification[] = [];
  const add = (kind: NotificationKind, fireDate: string | null) =>
    out.push({ id: notificationId(r.id, kind), reminderId: r.id, kind, fireDate, title: texts[kind].title, body: texts[kind].body(r.description) });

  if (r.targetDate) {
    const soonDate = addDaysISO(r.targetDate, -reminderThresholds.daysBeforeDue);
    if (soonDate > ctx.today) add('soon', soonDate);
    if (r.targetDate > ctx.today) add('due', r.targetDate);
  }
  if (r.targetOdometer !== null) {
    const kmLeft = r.targetOdometer - ctx.currentOdometer;
    const kind: NotificationKind | null = kmLeft <= 0 ? 'due' : kmLeft <= reminderThresholds.kmBeforeDue ? 'soon' : null;
    if (kind && !alreadyNotified.has(notificationId(r.id, kind)) && !out.some((n) => n.id === notificationId(r.id, kind))) add(kind, null);
  }
  // Data já passou ou chegou nos últimos dias: avisa agora, uma vez.
  if (r.targetDate && r.targetDate <= ctx.today) {
    const kind: NotificationKind = 'due';
    if (!alreadyNotified.has(notificationId(r.id, kind)) && !out.some((n) => n.id === notificationId(r.id, kind))) add(kind, null);
  } else if (r.targetDate && addDaysISO(r.targetDate, -reminderThresholds.daysBeforeDue) <= ctx.today) {
    const kind: NotificationKind = 'soon';
    if (!alreadyNotified.has(notificationId(r.id, kind)) && !out.some((n) => n.id === notificationId(r.id, kind))) add(kind, null);
  }
  return out;
}
