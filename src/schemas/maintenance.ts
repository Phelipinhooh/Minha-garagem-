import { z } from 'zod';

import { isIsoDate } from '@/domain/dates';
import { parseMoneyInput, warrantyEnd, type WarrantyType } from '@/domain/maintenance';
import { formatKm } from '@/domain/vehicle';

import { MAX_ODOMETER, parseKm } from './vehicle';

/**
 * Formulário de manutenção (seções 10.1, 10.2, 10.6 e 18).
 * A validação aqui dá retorno imediato; o banco (create_maintenance /
 * update_maintenance) continua sendo a autoridade sobre o km.
 */

export interface OdometerContext {
  /** Maior km já registrado para o veículo. */
  lastOdometer: number;
  /** Data (ISO) da leitura mais recente. */
  lastReadingDate: string;
}

export interface MaintenanceSchemaOptions {
  today: string;
  /** Na criação: regra de km estritamente maior para datas a partir da última leitura. */
  odometerContext?: OdometerContext | null;
}

const itemSchema = z.object({
  key: z.string(),
  selected: z.boolean(),
  name: z.string().trim().max(120, 'Nome do item com no máximo 120 caracteres.'),
  brand: z.string().trim().max(80, 'Marca com no máximo 80 caracteres.'),
  amount: z.string().trim(),
  quantity: z.number().positive().nullable(),
});

export type MaintenanceItemValues = z.input<typeof itemSchema>;

const WARRANTY_TYPES = ['none', 'days', 'months', 'odometer', 'date'] as const satisfies readonly WarrantyType[];

export function invalidOdometerMessage(last: number): string {
  return `Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: ${formatKm(last)}.`;
}

export function buildMaintenanceSchema({ today, odometerContext }: MaintenanceSchemaOptions) {
  return z
    .object({
      categoryId: z.string().min(1, 'Escolha o tipo de manutenção.'),
      categoryIsOther: z.boolean(),
      customType: z.string().trim().max(80, 'Descrição com no máximo 80 caracteres.'),
      itemName: z.string().trim().min(1, 'Informe a peça ou o serviço.').max(120, 'No máximo 120 caracteres.'),
      itemBrand: z.string().trim().max(80, 'Marca com no máximo 80 caracteres.'),
      itemModel: z.string().trim().max(80, 'Modelo com no máximo 80 caracteres.'),
      maintenanceDate: z.string().trim(),
      odometer: z.string().trim(),
      amount: z.string().trim(),
      workshopName: z.string().trim().max(120, 'No máximo 120 caracteres.'),
      warrantyType: z.enum(WARRANTY_TYPES),
      warrantyValue: z.string().trim(),
      warrantyDate: z.string().trim(),
      notes: z.string().trim().max(2000, 'Observações com no máximo 2.000 caracteres.'),
      items: z.array(itemSchema).max(30),
    })
    .superRefine((v, ctx) => {
      if (v.categoryIsOther && !v.customType) {
        ctx.addIssue({ code: 'custom', path: ['customType'], message: 'Descreva o tipo de manutenção.' });
      }

      if (!v.maintenanceDate) {
        ctx.addIssue({ code: 'custom', path: ['maintenanceDate'], message: 'Informe a data da manutenção.' });
      } else if (!isIsoDate(v.maintenanceDate) || v.maintenanceDate < '1900-01-01') {
        ctx.addIssue({ code: 'custom', path: ['maintenanceDate'], message: 'Data inválida.' });
      } else if (v.maintenanceDate > today) {
        ctx.addIssue({ code: 'custom', path: ['maintenanceDate'], message: 'A data da manutenção não pode ser no futuro.' });
      }

      const kmText = v.odometer.replace(/\./g, '');
      if (!v.odometer) {
        ctx.addIssue({ code: 'custom', path: ['odometer'], message: 'Informe a quilometragem do hodômetro.' });
      } else if (!/^\d+$/.test(kmText)) {
        ctx.addIssue({ code: 'custom', path: ['odometer'], message: 'A quilometragem deve ser um número inteiro, sem negativos.' });
      } else if (Number(kmText) > MAX_ODOMETER) {
        ctx.addIssue({ code: 'custom', path: ['odometer'], message: 'Quilometragem acima do limite aceito.' });
      } else if (
        odometerContext &&
        isIsoDate(v.maintenanceDate) &&
        v.maintenanceDate >= odometerContext.lastReadingDate &&
        Number(kmText) <= odometerContext.lastOdometer
      ) {
        ctx.addIssue({ code: 'custom', path: ['odometer'], message: invalidOdometerMessage(odometerContext.lastOdometer) });
      }

      if (v.amount && parseMoneyInput(v.amount) === undefined) {
        ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Valor inválido. Use o formato 85,90.' });
      }

      const n = Number(v.warrantyValue.replace(/\./g, ''));
      const isInt = /^\d+$/.test(v.warrantyValue.replace(/\./g, ''));
      if (v.warrantyType === 'days' && (!isInt || n < 1 || n > 3650)) {
        ctx.addIssue({ code: 'custom', path: ['warrantyValue'], message: 'Informe o prazo em dias (1 a 3.650).' });
      }
      if (v.warrantyType === 'months' && (!isInt || n < 1 || n > 120)) {
        ctx.addIssue({ code: 'custom', path: ['warrantyValue'], message: 'Informe o prazo em meses (1 a 120).' });
      }
      if (v.warrantyType === 'odometer' && (!isInt || n < 1 || n > MAX_ODOMETER)) {
        ctx.addIssue({ code: 'custom', path: ['warrantyValue'], message: 'Informe a quilometragem de garantia.' });
      }
      if (v.warrantyType === 'date') {
        if (!isIsoDate(v.warrantyDate)) {
          ctx.addIssue({ code: 'custom', path: ['warrantyDate'], message: 'Informe a data de vencimento da garantia.' });
        } else if (isIsoDate(v.maintenanceDate) && v.warrantyDate < v.maintenanceDate) {
          ctx.addIssue({ code: 'custom', path: ['warrantyDate'], message: 'O vencimento não pode ser antes da manutenção.' });
        }
      }

      v.items.forEach((item, i) => {
        if (!item.selected) return;
        if (!item.name) ctx.addIssue({ code: 'custom', path: ['items', i, 'name'], message: 'Informe o nome do item.' });
        if (item.amount && parseMoneyInput(item.amount) === undefined) {
          ctx.addIssue({ code: 'custom', path: ['items', i, 'amount'], message: 'Valor inválido.' });
        }
      });
    });
}

export type MaintenanceFormValues = z.input<ReturnType<typeof buildMaintenanceSchema>>;
export type MaintenanceFormOutput = z.output<ReturnType<typeof buildMaintenanceSchema>>;

export function emptyMaintenanceForm(today: string): MaintenanceFormValues {
  return {
    categoryId: '',
    categoryIsOther: false,
    customType: '',
    itemName: '',
    itemBrand: '',
    itemModel: '',
    maintenanceDate: today,
    odometer: '',
    amount: '',
    workshopName: '',
    warrantyType: 'none',
    warrantyValue: '',
    warrantyDate: '',
    notes: '',
    items: [],
  };
}

/** Dados prontos para o serviço. */
export interface MaintenanceInput {
  categoryId: string;
  customType: string | null;
  itemName: string;
  itemBrand: string | null;
  itemModel: string | null;
  maintenanceDate: string;
  odometer: number;
  amount: number | null;
  workshopName: string | null;
  warrantyType: WarrantyType | null;
  warrantyDays: number | null;
  warrantyMonths: number | null;
  warrantyOdometer: number | null;
  warrantyExpirationDate: string | null;
  notes: string | null;
  items: { itemName: string; itemBrand: string | null; quantity: number | null; totalAmount: number | null }[];
}

export function toMaintenanceInput(v: MaintenanceFormOutput): MaintenanceInput {
  const warrantyNumber = v.warrantyValue ? parseKm(v.warrantyValue) : null;
  const odometer = parseKm(v.odometer);
  // Prazo em dias/meses também grava a data de vencimento calculada.
  const computedEnd =
    v.warrantyType === 'days' || v.warrantyType === 'months'
      ? warrantyEnd(
          { type: v.warrantyType, days: warrantyNumber, months: warrantyNumber },
          v.maintenanceDate,
          odometer,
        ).date ?? null
      : null;
  return {
    categoryId: v.categoryId,
    customType: v.categoryIsOther ? v.customType || null : null,
    itemName: v.itemName,
    itemBrand: v.itemBrand || null,
    itemModel: v.itemModel || null,
    maintenanceDate: v.maintenanceDate,
    odometer,
    amount: v.amount ? (parseMoneyInput(v.amount) ?? null) : null,
    workshopName: v.workshopName || null,
    warrantyType: v.warrantyType === 'none' ? null : v.warrantyType,
    warrantyDays: v.warrantyType === 'days' ? warrantyNumber : null,
    warrantyMonths: v.warrantyType === 'months' ? warrantyNumber : null,
    warrantyOdometer: v.warrantyType === 'odometer' ? warrantyNumber : null,
    warrantyExpirationDate: v.warrantyType === 'date' ? v.warrantyDate : computedEnd,
    notes: v.notes || null,
    // Só os itens selecionados vão para o registro (seção 10.3).
    items: v.items
      .filter((i) => i.selected && i.name)
      .map((i) => ({
        itemName: i.name,
        itemBrand: i.brand || null,
        quantity: i.quantity,
        totalAmount: i.amount ? (parseMoneyInput(i.amount) ?? null) : null,
      })),
  };
}

/** Manutenção salva → valores iniciais do formulário de edição. */
export function maintenanceToFormValues(m: import('@/services/maintenance/maintenanceService').Maintenance): MaintenanceFormValues {
  const warrantyValue =
    m.warrantyType === 'days' ? m.warrantyDays : m.warrantyType === 'months' ? m.warrantyMonths : m.warrantyType === 'odometer' ? m.warrantyOdometer : null;
  return {
    categoryId: m.categoryId,
    categoryIsOther: m.categoryIsSystem && m.categoryName === 'Outros',
    customType: m.customType ?? '',
    itemName: m.itemName,
    itemBrand: m.itemBrand ?? '',
    itemModel: m.itemModel ?? '',
    maintenanceDate: m.maintenanceDate,
    odometer: String(m.odometer),
    amount: m.amount !== null ? m.amount.toFixed(2).replace('.', ',') : '',
    workshopName: m.workshopName ?? '',
    warrantyType: m.warrantyType ?? 'none',
    warrantyValue: warrantyValue !== null ? String(warrantyValue) : '',
    warrantyDate: m.warrantyType === 'date' ? (m.warrantyExpirationDate ?? '') : '',
    notes: m.notes ?? '',
    items: m.items.map((i) => ({
      key: i.id,
      selected: true,
      name: i.itemName,
      brand: i.itemBrand ?? '',
      amount: i.totalAmount !== null ? i.totalAmount.toFixed(2).replace('.', ',') : '',
      quantity: i.quantity,
    })),
  };
}
