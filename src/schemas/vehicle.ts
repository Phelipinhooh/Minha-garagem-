import { z } from 'zod';

import { OTHER_TYPE_CODE } from '@/domain/vehicle';
import { formatPlate, isValidPlate, normalizePlate } from '@/domain/plate';

/** Validações do cadastro/edição de veículo (seções 8.2, 8.3 e 18). */
export const MAX_ODOMETER = 9_999_999;

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => v || null)
    .nullable()
    .optional();

const yearText = (requiredMessage?: string) =>
  z
    .string()
    .trim()
    .refine((v) => (requiredMessage ? v.length > 0 : true), requiredMessage ?? '')
    .refine((v) => v === '' || /^\d{4}$/.test(v), 'Informe o ano com 4 dígitos.');

export function buildVehicleSchema(currentYear = new Date().getFullYear(), options: { requireOdometer?: boolean } = {}) {
  const requireOdometer = options.requireOdometer ?? true;
  return z
    .object({
      vehicleTypeId: z.string().min(1, 'Escolha o tipo de veículo.'),
      vehicleTypeCode: z.string(),
      otherTypeDescription: z.string().trim().max(60, 'Descrição com no máximo 60 caracteres.'),
      brandId: z.string().nullable(),
      customBrand: z.string().trim().max(80, 'Marca com no máximo 80 caracteres.'),
      modelId: z.string().nullable(),
      customModel: z.string().trim().max(80, 'Modelo com no máximo 80 caracteres.'),
      manufactureYear: yearText('Informe o ano de fabricação.'),
      modelYear: yearText(),
      engineDescription: optionalText(60, 'Motorização com no máximo 60 caracteres.'),
      licensePlate: z
        .string()
        .trim()
        .refine((v) => isValidPlate(v), 'Placa inválida. Use o formato antigo (ABC-1234) ou Mercosul (ABC1D23).'),
      odometer: z.string().trim(),
      usageType: z.enum(['personal', 'work']).nullable(),
    })
    .superRefine((v, ctx) => {
      if (v.vehicleTypeCode === OTHER_TYPE_CODE && !v.otherTypeDescription) {
        ctx.addIssue({ code: 'custom', path: ['otherTypeDescription'], message: 'Descreva o tipo de veículo.' });
      }
      if (!v.brandId && !v.customBrand) ctx.addIssue({ code: 'custom', path: ['customBrand'], message: 'Informe a marca.' });
      if (!v.modelId && !v.customModel) ctx.addIssue({ code: 'custom', path: ['customModel'], message: 'Informe o modelo.' });

      const year = Number(v.manufactureYear);
      if (/^\d{4}$/.test(v.manufactureYear) && (year < 1900 || year > currentYear + 1)) {
        ctx.addIssue({ code: 'custom', path: ['manufactureYear'], message: `Ano de fabricação entre 1900 e ${currentYear + 1}.` });
      }
      if (/^\d{4}$/.test(v.modelYear) && /^\d{4}$/.test(v.manufactureYear)) {
        const modelYear = Number(v.modelYear);
        if (modelYear < year || modelYear > year + 1) {
          ctx.addIssue({ code: 'custom', path: ['modelYear'], message: 'O ano/modelo deve ser igual ao de fabricação ou o seguinte.' });
        }
      }

      if (requireOdometer) {
        if (!v.odometer) ctx.addIssue({ code: 'custom', path: ['odometer'], message: 'Informe a quilometragem atual.' });
        else if (!/^\d+$/.test(v.odometer.replace(/\./g, ''))) {
          ctx.addIssue({ code: 'custom', path: ['odometer'], message: 'A quilometragem deve ser um número inteiro, sem negativos.' });
        } else if (Number(v.odometer.replace(/\./g, '')) > MAX_ODOMETER) {
          ctx.addIssue({ code: 'custom', path: ['odometer'], message: 'Quilometragem acima do limite aceito.' });
        }
      }
    });
}

export type VehicleFormValues = z.input<ReturnType<typeof buildVehicleSchema>>;
export type VehicleFormOutput = z.output<ReturnType<typeof buildVehicleSchema>>;

export const emptyVehicleForm: VehicleFormValues = {
  vehicleTypeId: '',
  vehicleTypeCode: '',
  otherTypeDescription: '',
  brandId: null,
  customBrand: '',
  modelId: null,
  customModel: '',
  manufactureYear: '',
  modelYear: '',
  engineDescription: '',
  licensePlate: '',
  odometer: '',
  usageType: null,
};

/** Km digitado ("25.000" ou "25000") como inteiro. */
export function parseKm(value: string): number {
  return Number(value.trim().replace(/\./g, ''));
}

export const odometerUpdateSchema = z.object({
  odometer: z
    .string()
    .trim()
    .min(1, 'Informe a nova quilometragem.')
    .refine((v) => /^\d+$/.test(v.replace(/\./g, '')), 'A quilometragem deve ser um número inteiro, sem negativos.')
    .refine((v) => Number(v.replace(/\./g, '')) <= MAX_ODOMETER, 'Quilometragem acima do limite aceito.'),
});
export type OdometerUpdateInput = z.infer<typeof odometerUpdateSchema>;

/** Valores do formulário → dados do serviço (marca/modelo do catálogo têm prioridade). */
export function toVehicleInput(v: VehicleFormOutput): import('@/services/vehicles/vehicleService').VehicleInput {
  return {
    vehicleTypeId: v.vehicleTypeId,
    otherTypeDescription: v.vehicleTypeCode === OTHER_TYPE_CODE ? v.otherTypeDescription || null : null,
    brandId: v.brandId,
    customBrand: v.brandId ? null : v.customBrand || null,
    modelId: v.brandId ? v.modelId : null,
    customModel: v.brandId && v.modelId ? null : v.customModel || null,
    manufactureYear: Number(v.manufactureYear),
    modelYear: v.modelYear ? Number(v.modelYear) : null,
    engineDescription: v.engineDescription ?? null,
    licensePlate: normalizePlate(v.licensePlate),
    usageType: v.usageType,
  };
}

/** Veículo salvo → valores iniciais do formulário de edição. */
export function vehicleToFormValues(v: import('@/services/vehicles/vehicleService').Vehicle): VehicleFormValues {
  return {
    vehicleTypeId: v.vehicleTypeId,
    vehicleTypeCode: v.typeCode,
    otherTypeDescription: v.otherTypeDescription ?? '',
    brandId: v.brandId,
    customBrand: v.customBrand ?? '',
    modelId: v.modelId,
    customModel: v.customModel ?? '',
    manufactureYear: String(v.manufactureYear),
    modelYear: v.modelYear ? String(v.modelYear) : '',
    engineDescription: v.engineDescription ?? '',
    licensePlate: formatPlate(v.licensePlate),
    odometer: String(v.currentOdometer),
    usageType: v.usageType === 'personal' || v.usageType === 'work' ? v.usageType : null,
  };
}
