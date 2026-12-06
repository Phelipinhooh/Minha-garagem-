import { z } from 'zod';

import { isIsoDate } from '@/domain/dates';

import { parseKm } from './vehicle';

/**
 * Lembrete simples (seção 12.1): tipo, descrição, data e/ou km previstos,
 * observações e aviso. Exige pelo menos um critério de vencimento.
 */
export interface ReminderSchemaContext {
  today: string;
  /** Km atual do veículo escolhido (o km previsto precisa ser maior). */
  currentOdometer: number | null;
}

const text = (max: number, tooLong: string) => z.string().trim().max(max, tooLong);

export function buildReminderSchema({ today, currentOdometer }: ReminderSchemaContext) {
  return z
    .object({
      vehicleId: z.string().min(1, 'Escolha o veículo.'),
      categoryId: z.string().min(1, 'Escolha o tipo de manutenção.'),
      description: text(120, 'Use até 120 caracteres.').min(1, 'Descreva o lembrete.'),
      targetDate: z.string().refine((v) => v === '' || (isIsoDate(v) && v >= today), 'A data prevista não pode ser anterior a hoje.'),
      targetOdometer: z.string().trim().refine((v) => v === '' || /^\d{1,7}$/.test(v.replace(/[.\s]/g, '')), 'A quilometragem deve ser um número inteiro, sem negativos.'),
      notes: text(1000, 'Use até 1.000 caracteres.'),
      notificationEnabled: z.boolean(),
    })
    .superRefine((v, ctx) => {
      const hasKm = v.targetOdometer.trim() !== '';
      if (v.targetDate === '' && !hasKm) {
        ctx.addIssue({ code: 'custom', path: ['targetDate'], message: 'Informe a data prevista, a quilometragem prevista ou as duas.' });
      }
      if (hasKm && /^\d{1,7}$/.test(v.targetOdometer.replace(/[.\s]/g, ''))) {
        const km = parseKm(v.targetOdometer);
        if (km <= 0) ctx.addIssue({ code: 'custom', path: ['targetOdometer'], message: 'A quilometragem deve ser maior que zero.' });
        else if (currentOdometer !== null && km <= currentOdometer) {
          ctx.addIssue({ code: 'custom', path: ['targetOdometer'], message: `A quilometragem prevista precisa ser maior que a atual (${currentOdometer.toLocaleString('pt-BR')} km).` });
        }
      }
    });
}

export type ReminderFormValues = z.input<ReturnType<typeof buildReminderSchema>>;

export interface ReminderInput {
  vehicleId: string;
  categoryId: string;
  description: string;
  targetDate: string | null;
  targetOdometer: number | null;
  notes: string | null;
  notificationEnabled: boolean;
}

export function toReminderInput(v: ReminderFormValues): ReminderInput {
  return {
    vehicleId: v.vehicleId,
    categoryId: v.categoryId,
    description: v.description.trim(),
    targetDate: v.targetDate === '' ? null : v.targetDate,
    targetOdometer: v.targetOdometer.trim() === '' ? null : parseKm(v.targetOdometer),
    notes: v.notes.trim() === '' ? null : v.notes.trim(),
    notificationEnabled: v.notificationEnabled,
  };
}
