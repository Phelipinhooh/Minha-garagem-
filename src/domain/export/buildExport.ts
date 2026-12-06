/**
 * Monta o arquivo de exportação dos dados do titular (LGPD: acesso e
 * portabilidade; D10: gerado no próprio aparelho). Função pura e testável.
 *
 * Fotos e notas fiscais não vão dentro do JSON (só os metadados): o
 * arquivo fica leve e as imagens continuam disponíveis no app.
 */
export const EXPORT_FORMAT_VERSION = 1;

export const EXPORT_SECTIONS = [
  'profile',
  'consents',
  'vehicles',
  'odometer_readings',
  'odometer_corrections',
  'maintenance_records',
  'maintenance_items',
  'maintenance_attachments',
  'maintenance_ocr_results',
  'maintenance_reminders',
  'custom_categories',
] as const;

export type ExportSection = (typeof EXPORT_SECTIONS)[number];
export type ExportRow = Record<string, unknown>;
export type ExportData = Record<ExportSection, ExportRow[]>;

export interface UserDataExport {
  format: 'minha-garagem-export';
  format_version: number;
  generated_at: string;
  app: { name: string; version: string };
  notes: string[];
  counts: Record<ExportSection, number>;
  data: ExportData;
}

export function buildExport(data: ExportData, options: { generatedAt: Date; appVersion: string }): UserDataExport {
  const counts = Object.fromEntries(EXPORT_SECTIONS.map((s) => [s, data[s]?.length ?? 0])) as Record<ExportSection, number>;
  const ordered = Object.fromEntries(EXPORT_SECTIONS.map((s) => [s, data[s] ?? []])) as ExportData;
  return {
    format: 'minha-garagem-export',
    format_version: EXPORT_FORMAT_VERSION,
    generated_at: options.generatedAt.toISOString(),
    app: { name: 'Minha Garagem', version: options.appVersion },
    notes: [
      'Exportação dos seus dados pessoais (LGPD, art. 18). Gerada no seu aparelho.',
      'Fotos de veículos e de notas fiscais não estão incluídas; constam apenas os metadados (nome, tamanho e data).',
      'Senha e tokens de acesso nunca são exportados.',
    ],
    counts,
    data: ordered,
  };
}

export function exportFileName(generatedAt: Date): string {
  const stamp = generatedAt.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  return `minha-garagem-dados-${stamp}.json`;
}
