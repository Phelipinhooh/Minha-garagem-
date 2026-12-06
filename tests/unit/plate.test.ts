import { formatPlate, isValidPlate, normalizePlate, plateFormat } from '@/domain/plate';

import { assertNotProduction, fakePlate, fakePlates } from '../utils/fakePlate';

describe('placas', () => {
  it('normaliza removendo hífen/espaços e em maiúsculas', () => {
    expect(normalizePlate(' zzz-1234 ')).toBe('ZZZ1234');
    expect(normalizePlate('zzz1z23')).toBe('ZZZ1Z23');
    expect(normalizePlate('   ')).toBeNull();
    expect(normalizePlate(undefined)).toBeNull();
  });

  it('aceita formato antigo e Mercosul e rejeita o resto', () => {
    expect(plateFormat('ZZZ1234')).toBe('old');
    expect(plateFormat('ZZZ1Z23')).toBe('mercosul');
    expect(isValidPlate('ZZ-12345')).toBe(false);
    expect(isValidPlate('ZZZ12Z3')).toBe(false);
    expect(isValidPlate('')).toBe(true); // opcional
  });

  it('formata para exibição', () => {
    expect(formatPlate('zzz1234')).toBe('ZZZ-1234');
    expect(formatPlate('ZZZ1Z23')).toBe('ZZZ1Z23');
    expect(formatPlate(null)).toBe('');
  });
});

describe('gerador de placas fictícias', () => {
  it('gera placas válidas, marcadas como fictícias e com prefixo ZZ', () => {
    for (const plate of fakePlates(200)) {
      expect(plate.isFictitious).toBe(true);
      expect(plate.value.startsWith('ZZ')).toBe(true);
      expect(isValidPlate(plate.value)).toBe(true);
      expect(plateFormat(plate.value)).toBe(plate.format);
    }
  });

  it('é determinístico com semente', () => {
    expect(fakePlate({ seed: 42 })).toEqual(fakePlate({ seed: 42 }));
    expect(fakePlate({ seed: 1, format: 'old' }).format).toBe('old');
    expect(fakePlate({ seed: 1, format: 'mercosul' }).format).toBe('mercosul');
  });

  it('gera placas distintas em lote', () => {
    const values = fakePlates(50, 3).map((p) => p.value);
    expect(new Set(values).size).toBe(50);
  });

  it('é bloqueado em produção', () => {
    expect(() => assertNotProduction('production')).toThrow('bloqueado em produção');
    expect(() => assertNotProduction('development')).not.toThrow();
  });
});
