import {
  compareReadings,
  correctionBounds,
  filtersSummary,
  hasActiveFilters,
  historyCountLabel,
  normalizeFilters,
  readingSourceLabel,
  validateFilters,
} from '@/domain/history';
import { ocrExtractedData } from '@/domain/ocr/invoiceToForm';
import { parseInvoice } from '@/domain/ocr/parseInvoice';
import { hasOcrContent, parseStoredOcr } from '@/domain/ocr/storedOcr';
import { boundsHint, buildOdometerCorrectionSchema } from '@/schemas/odometerCorrection';

describe('filtros do histórico', () => {
  it('normaliza e detecta filtros ativos', () => {
    expect(normalizeFilters({ categoryId: '', from: '2025-01-01', to: undefined })).toEqual({ from: '2025-01-01' });
    expect(hasActiveFilters({})).toBe(false);
    expect(hasActiveFilters({ to: '2025-02-01' })).toBe(true);
  });

  it('valida o período', () => {
    expect(validateFilters({ from: '2025-01-01', to: '2025-03-31' })).toBeNull();
    expect(validateFilters({ from: '2025-01-01', to: '2025-01-01' })).toBeNull();
    expect(validateFilters({ from: '2025-04-01', to: '2025-03-31' })).toBe('O período inicial precisa ser anterior ou igual ao final.');
    expect(validateFilters({ from: '2025-02-31' })).toBe('Período inicial inválido.');
    expect(validateFilters({ to: 'ontem' })).toBe('Período final inválido.');
  });

  it('resume os filtros em português', () => {
    expect(filtersSummary({ categoryId: 'x', from: '2025-01-01', to: '2025-03-31' }, 'Freios')).toBe('Freios · 01/01/2025 a 31/03/2025');
    expect(filtersSummary({ from: '2025-01-01' })).toBe('a partir de 01/01/2025');
    expect(filtersSummary({ to: '2025-03-31' })).toBe('até 31/03/2025');
    expect(filtersSummary({})).toBe('');
  });

  it('conta resultados com e sem filtro', () => {
    expect(historyCountLabel(1, 1, false)).toBe('1 manutenção');
    expect(historyCountLabel(3, 5, false)).toBe('3 manutenções');
    expect(historyCountLabel(2, 5, true)).toBe('2 de 5 manutenções');
    expect(historyCountLabel(0, 1, true)).toBe('0 de 1 manutenção');
  });
});

describe('leituras do hodômetro', () => {
  const readings = [
    { id: 'reg', readingDate: '2025-01-10', createdAt: '2025-01-10T10:00:00Z', odometer: 10000 },
    { id: 'retro', readingDate: '2024-12-01', createdAt: '2025-01-11T10:00:00Z', odometer: 8000 },
    { id: 'a', readingDate: '2025-02-01', createdAt: '2025-02-01T09:00:00Z', odometer: 11000 },
    { id: 'b', readingDate: '2025-02-01', createdAt: '2025-02-01T12:00:00Z', odometer: 12000 },
    { id: 'c', readingDate: '2025-03-01', createdAt: '2025-03-01T09:00:00Z', odometer: 13000 },
  ];

  it('rótulos de origem', () => {
    expect(readingSourceLabel('vehicle_registration')).toBe('Cadastro do veículo');
    expect(readingSourceLabel('retroactive_maintenance')).toBe('Manutenção anterior ao cadastro');
    expect(readingSourceLabel('desconhecida')).toBe('Leitura');
  });

  it('ordena por data, registro e km', () => {
    expect([...readings].sort(compareReadings).map((r) => r.id)).toEqual(['retro', 'reg', 'a', 'b', 'c']);
  });

  it('limites como o banco: mesmo dia pela ordem de registro', () => {
    expect(correctionBounds(readings, 'a')).toEqual({ min: 10000, max: 12000 });
    expect(correctionBounds(readings, 'b')).toEqual({ min: 11000, max: 13000 });
    expect(correctionBounds(readings, 'c')).toEqual({ min: 12000, max: undefined });
    expect(correctionBounds(readings, 'retro')).toEqual({ min: undefined, max: 10000 });
    expect(correctionBounds(readings, 'nenhuma')).toEqual({});
  });
});

describe('esquema da correção do km', () => {
  const schema = buildOdometerCorrectionSchema(11000, { min: 10000, max: 12000 });
  const err = (values: { odometer: string; reason: string }) => {
    const r = schema.safeParse(values);
    return r.success ? null : r.error.issues[0]?.message;
  };

  it('aceita valor dentro dos limites com motivo', () => {
    expect(err({ odometer: '11.500', reason: 'Erro de digitação fictício' })).toBeNull();
  });

  it('recusa motivo curto, valor igual, fora da ordem e inválido', () => {
    expect(err({ odometer: '11500', reason: 'abc' })).toBe('Informe o motivo da correção (mínimo de 5 caracteres).');
    expect(err({ odometer: '11.000', reason: 'Motivo fictício' })).toBe('O valor informado é igual ao atual.');
    expect(err({ odometer: '12000', reason: 'Motivo fictício' })).toBe(
      'A correção precisa manter a ordem das leituras: informe um valor maior que 10.000 km e menor que 12.000 km.',
    );
    expect(err({ odometer: '-5', reason: 'Motivo fictício' })).toBe('Use apenas números (ex.: 25.000).');
  });

  it('dica de limites', () => {
    expect(boundsHint({ min: 10000 })).toBe('informe um valor maior que 10.000 km');
    expect(boundsHint({})).toBe('qualquer valor é aceito');
  });
});

describe('dados do OCR guardados', () => {
  const nota = [
    'OFICINA MODELO FICTICIA LTDA',
    'EMISSAO: 14/03/2025',
    '001 OLEO MOTOR 10W40 SINTETICO 4 UN 42,50 170,00',
    'VALOR TOTAL R$ 457,90',
  ].join('\n');

  it('lê o que o app grava (ocrExtractedData)', () => {
    const o = parseStoredOcr({
      provider: 'tesseractjs-on-device',
      extracted_data: ocrExtractedData(parseInvoice(nota)),
      reviewed_by_user: true,
      processed_at: '2025-03-14T13:00:00Z',
    });
    expect(o).not.toBeNull();
    expect(o!.providerLabel).toBe('Tesseract.js, no aparelho (navegador)');
    expect(o!.totalAmount).toBe(457.9);
    expect(o!.date).toBe('2025-03-14');
    expect(o!.items.length).toBeGreaterThan(0);
    expect(hasOcrContent(o!)).toBe(true);
  });

  it('ignora dados inesperados sem quebrar', () => {
    expect(parseStoredOcr(null)).toBeNull();
    expect(parseStoredOcr({ provider: 'nuvem', extracted_data: {}, reviewed_by_user: true, processed_at: '' })).toBeNull();
    const o = parseStoredOcr({
      provider: 'mlkit-on-device',
      extracted_data: { issuerName: 42, totalAmount: 'muito', items: 'x' },
      reviewed_by_user: false,
      processed_at: '2025-03-14T13:00:00Z',
    });
    expect(o).toMatchObject({ issuerName: null, totalAmount: null, items: [] });
    expect(hasOcrContent(o!)).toBe(false);
  });
});
