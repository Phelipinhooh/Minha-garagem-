import { z } from 'zod';

/**
 * Dados do OCR guardados com a manutenção (maintenance_ocr_results), já
 * revisados pelo usuário. Só os campos seguros gravados por ocrExtractedData;
 * nunca o texto bruto. A leitura é defensiva: dado inesperado vira null.
 */
const num = z.number().finite().nullable().optional().catch(null);
const str = (max: number) => z.string().max(max).nullable().optional().catch(null);

const extractedSchema = z.object({
  issuerName: str(200),
  date: str(10),
  totalAmount: num,
  brand: str(80),
  items: z
    .array(
      z.object({
        description: z.string().max(120),
        quantity: num,
        unitAmount: num,
        totalAmount: num,
      }),
    )
    .max(30)
    .optional()
    .catch([]),
});

export type OcrProviderName = 'mlkit-on-device' | 'tesseractjs-on-device';

export interface StoredOcrItem {
  description: string;
  quantity: number | null;
  unitAmount: number | null;
  totalAmount: number | null;
}

export interface StoredOcr {
  provider: OcrProviderName;
  providerLabel: string;
  processedAt: string;
  reviewedByUser: boolean;
  issuerName: string | null;
  date: string | null;
  totalAmount: number | null;
  brand: string | null;
  items: StoredOcrItem[];
}

export const ocrProviderLabels: Record<OcrProviderName, string> = {
  'mlkit-on-device': 'ML Kit, no aparelho (Android)',
  'tesseractjs-on-device': 'Tesseract.js, no aparelho (navegador)',
};

export interface StoredOcrRow {
  provider: string;
  extracted_data: unknown;
  reviewed_by_user: boolean;
  processed_at: string;
}

export function parseStoredOcr(row: StoredOcrRow | null | undefined): StoredOcr | null {
  if (!row || !(row.provider in ocrProviderLabels)) return null;
  const parsed = extractedSchema.safeParse(row.extracted_data);
  if (!parsed.success) return null;
  const d = parsed.data;
  const items = (d.items ?? []).map((i) => ({
    description: i.description,
    quantity: i.quantity ?? null,
    unitAmount: i.unitAmount ?? null,
    totalAmount: i.totalAmount ?? null,
  }));
  return {
    provider: row.provider as OcrProviderName,
    providerLabel: ocrProviderLabels[row.provider as OcrProviderName],
    processedAt: row.processed_at,
    reviewedByUser: row.reviewed_by_user,
    issuerName: d.issuerName ?? null,
    date: d.date ?? null,
    totalAmount: d.totalAmount ?? null,
    brand: d.brand ?? null,
    items,
  };
}

/** Há algo para mostrar? */
export function hasOcrContent(o: StoredOcr): boolean {
  return Boolean(o.issuerName || o.date || o.totalAmount !== null || o.brand || o.items.length);
}
