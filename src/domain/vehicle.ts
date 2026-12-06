/**
 * Regras de exibição de veículos (seção 8). Puras e testáveis.
 * Marca/modelo vêm do catálogo ou foram digitados pelo usuário (D6).
 */
export const OTHER_TYPE_CODE = 'other';

export type UsageType = 'personal' | 'work';

export const usageLabels: Record<UsageType, string> = {
  personal: 'Pessoal',
  work: 'Profissional',
};

/** Rótulo de uso; valores antigos fora da Fase 1 aparecem como "Outro uso". */
export function usageLabel(value: string | null | undefined): string {
  if (!value) return '';
  return usageLabels[value as UsageType] ?? 'Outro uso';
}

export interface VehicleNames {
  brandName?: string | null;
  modelName?: string | null;
  customBrand?: string | null;
  customModel?: string | null;
}

export function brandLabel(v: VehicleNames): string {
  return (v.brandName ?? v.customBrand ?? '').trim();
}

export function modelLabel(v: VehicleNames): string {
  return (v.modelName ?? v.customModel ?? '').trim();
}

/** "Volkswagen Gol"; o catálogo tem prioridade sobre o texto manual. */
export function vehicleTitle(v: VehicleNames): string {
  return [brandLabel(v), modelLabel(v)].filter(Boolean).join(' ') || 'Veículo';
}

/** Tipo exibido: "Outros" usa a descrição informada pelo usuário. */
export function vehicleTypeLabel(typeCode: string | null | undefined, typeName: string | null | undefined, otherDescription?: string | null): string {
  if (typeCode === OTHER_TYPE_CODE && otherDescription?.trim()) return otherDescription.trim();
  return typeName ?? '';
}

/** "2020" ou "2020/2021" (fabricação/modelo). */
export function yearLabel(manufactureYear: number, modelYear?: number | null): string {
  return modelYear && modelYear !== manufactureYear ? `${manufactureYear}/${modelYear}` : String(manufactureYear);
}

const kmFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** "25.000 km". */
export function formatKm(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return `${kmFormatter.format(value)} km`;
}

/** Ícone (Ionicons) por tipo de veículo; nunca restrito a motos. */
export function vehicleTypeIcon(typeCode: string | null | undefined): 'car-outline' | 'bicycle-outline' | 'bus-outline' | 'cube-outline' | 'car-sport-outline' {
  switch (typeCode) {
    case 'car':
      return 'car-outline';
    case 'motorcycle':
      return 'bicycle-outline';
    case 'van':
      return 'bus-outline';
    case 'truck':
      return 'cube-outline';
    default:
      return 'car-sport-outline';
  }
}

/** Texto do aviso de exclusão (seção 8.7). */
export function deletionWarning(counts: { maintenances: number; reminders: number; files: number }): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return (
    'Serão removidos também: ' +
    [
      plural(counts.maintenances, 'manutenção', 'manutenções'),
      plural(counts.reminders, 'lembrete', 'lembretes'),
      plural(counts.files, 'foto ou nota fiscal', 'fotos e notas fiscais'),
    ].join(', ') +
    '. Esta ação não pode ser desfeita.'
  );
}
