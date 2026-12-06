import { moneyToInput } from '../maintenance';

import type { InvoiceDraft } from './parseInvoice';

/**
 * Campos da nota lidos pelo OCR → sugestões para o formulário de manutenção
 * (seção 10.3). Só preenche o que o parser achou com padrão forte; campos
 * não identificados ficam como estão. O usuário revisa tudo antes de salvar.
 */
export type SuggestedField = 'workshopName' | 'maintenanceDate' | 'amount' | 'itemName' | 'itemBrand' | 'items';

export interface InvoiceSuggestion {
  workshopName?: string;
  maintenanceDate?: string;
  /** Total pago (nunca a soma dos itens). */
  amount?: string;
  itemName?: string;
  itemBrand?: string;
  items: { key: string; selected: boolean; name: string; brand: string; amount: string; quantity: number | null }[];
  fields: SuggestedField[];
}

export function invoiceToForm(draft: InvoiceDraft, options: { today: string; currentItemName?: string }): InvoiceSuggestion {
  const fields: SuggestedField[] = [];
  const out: InvoiceSuggestion = { items: [], fields };

  if (draft.issuerName) {
    out.workshopName = draft.issuerName.slice(0, 120);
    fields.push('workshopName');
  }
  // Data da nota no futuro não é confiável (o parser já descarta; reforço aqui).
  if (draft.date && draft.date <= options.today) {
    out.maintenanceDate = draft.date;
    fields.push('maintenanceDate');
  }
  if (draft.totalAmount !== undefined) {
    out.amount = moneyToInput(draft.totalAmount);
    fields.push('amount');
  }
  if (draft.brand) {
    out.itemBrand = draft.brand.slice(0, 80);
    fields.push('itemBrand');
  }
  if (draft.items.length > 0) {
    out.items = draft.items.slice(0, 30).map((item, i) => ({
      key: `ocr-${i}`,
      selected: true,
      name: item.description.slice(0, 120),
      brand: '',
      amount: item.totalAmount !== undefined ? moneyToInput(item.totalAmount) : '',
      quantity: item.quantity ?? null,
    }));
    fields.push('items');
    // Nome da peça/serviço: o primeiro item, só se o usuário ainda não digitou.
    if (!options.currentItemName?.trim()) {
      out.itemName = out.items[0]?.name;
      fields.push('itemName');
    }
  }
  return out;
}

/** Só o que é permitido guardar do OCR: os campos sugeridos, nunca o texto bruto. */
export function ocrExtractedData(draft: InvoiceDraft): Record<string, unknown> {
  return {
    issuerName: draft.issuerName ?? null,
    date: draft.date ?? null,
    totalAmount: draft.totalAmount ?? null,
    brand: draft.brand ?? null,
    items: draft.items.slice(0, 30).map((i) => ({
      description: i.description.slice(0, 120),
      quantity: i.quantity ?? null,
      unitAmount: i.unitAmount ?? null,
      totalAmount: i.totalAmount ?? null,
    })),
  };
}
