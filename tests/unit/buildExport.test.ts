import { EXPORT_SECTIONS, buildExport, exportFileName, type ExportData } from '@/domain/export/buildExport';

const empty = () => Object.fromEntries(EXPORT_SECTIONS.map((s) => [s, []])) as unknown as ExportData;

describe('buildExport', () => {
  it('inclui todas as seções, contagens e metadados', () => {
    const data = empty();
    data.vehicles = [{ id: 'v1' }, { id: 'v2' }];
    data.profile = [{ id: 'u1', full_name: 'Pessoa Teste' }];
    const result = buildExport(data, { generatedAt: new Date('2026-12-06T12:00:00Z'), appVersion: '1.0.0' });
    expect(result.format).toBe('minha-garagem-export');
    expect(result.generated_at).toBe('2026-12-06T12:00:00.000Z');
    expect(result.app.version).toBe('1.0.0');
    expect(Object.keys(result.data)).toEqual([...EXPORT_SECTIONS]);
    expect(result.counts.vehicles).toBe(2);
    expect(result.counts.maintenance_records).toBe(0);
  });

  it('seção ausente vira lista vazia', () => {
    const partial = { profile: [{ id: 'u1' }] } as unknown as ExportData;
    const result = buildExport(partial, { generatedAt: new Date(), appVersion: '1.0.0' });
    expect(result.data.odometer_corrections).toEqual([]);
    expect(result.counts.odometer_corrections).toBe(0);
  });

  it('nome de arquivo com data e hora, sem caracteres problemáticos', () => {
    expect(exportFileName(new Date('2026-12-06T09:05:07Z'))).toBe('minha-garagem-dados-20261206-090507.json');
  });
});
