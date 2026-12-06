import { z } from 'zod';

import { formatKm } from '@/domain/vehicle';

import { MAX_ODOMETER, parseKm } from './vehicle';

/**
 * Correção auditada de uma leitura do hodômetro (D5, seção 11.4). A regra de
 * ordem fica no banco (correct_odometer_reading); aqui só o retorno imediato.
 */
export function buildOdometerCorrectionSchema(currentValue: number, bounds: { min?: number; max?: number } = {}) {
  return z
    .object({
      odometer: z
        .string()
        .trim()
        .min(1, 'Informe a quilometragem correta.')
        .refine((v) => /^\d{1,3}(\.?\d{3})*$|^\d+$/.test(v), 'Use apenas números (ex.: 25.000).'),
      reason: z
        .string()
        .trim()
        .min(5, 'Informe o motivo da correção (mínimo de 5 caracteres).')
        .max(500, 'Motivo com no máximo 500 caracteres.'),
    })
    .superRefine((values, ctx) => {
      const km = parseKm(values.odometer);
      if (!Number.isInteger(km) || km < 0 || km > MAX_ODOMETER) {
        ctx.addIssue({ code: 'custom', path: ['odometer'], message: 'Quilometragem inválida.' });
        return;
      }
      if (km === currentValue) {
        ctx.addIssue({ code: 'custom', path: ['odometer'], message: 'O valor informado é igual ao atual.' });
        return;
      }
      if ((bounds.min !== undefined && km <= bounds.min) || (bounds.max !== undefined && km >= bounds.max)) {
        ctx.addIssue({ code: 'custom', path: ['odometer'], message: `A correção precisa manter a ordem das leituras: ${boundsHint(bounds)}.` });
      }
    });
}

export type OdometerCorrectionValues = z.input<ReturnType<typeof buildOdometerCorrectionSchema>>;

/** "informe um valor maior que 10.000 km e menor que 12.000 km". */
export function boundsHint(bounds: { min?: number; max?: number }): string {
  const parts: string[] = [];
  if (bounds.min !== undefined) parts.push(`maior que ${formatKm(bounds.min)}`);
  if (bounds.max !== undefined) parts.push(`menor que ${formatKm(bounds.max)}`);
  return parts.length ? `informe um valor ${parts.join(' e ')}` : 'qualquer valor é aceito';
}
