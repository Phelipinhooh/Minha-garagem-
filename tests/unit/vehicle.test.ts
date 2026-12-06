import { QUALITY_STEPS, nextQualityStep, resizeTarget } from '@/domain/imageCompression';
import { deletionWarning, formatKm, usageLabel, vehicleTitle, vehicleTypeLabel, yearLabel } from '@/domain/vehicle';
import { buildVehicleSchema, emptyVehicleForm, parseKm, toVehicleInput, vehicleToFormValues, type VehicleFormValues } from '@/schemas/vehicle';

import { fakePlate } from '../utils/fakePlate';

const schema = buildVehicleSchema(2026);
const car: VehicleFormValues = {
  ...emptyVehicleForm,
  vehicleTypeId: 'type-car',
  vehicleTypeCode: 'car',
  brandId: 'brand-1',
  modelId: 'model-1',
  manufactureYear: '2020',
  odometer: '25000',
};
const issue = (values: VehicleFormValues, path: string, s = schema) =>
  s.safeParse(values).error?.issues.find((i) => i.path.join('.') === path)?.message;

describe('esquema do veículo', () => {
  it('aceita carro do catálogo, sem placa', () => {
    expect(schema.safeParse(car).success).toBe(true);
  });

  it('exige tipo, marca, modelo, ano e quilometragem', () => {
    const result = schema.safeParse(emptyVehicleForm);
    const paths = result.error?.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['vehicleTypeId', 'customBrand', 'customModel', 'manufactureYear', 'odometer']));
  });

  it('marca e modelo manuais substituem o catálogo', () => {
    expect(schema.safeParse({ ...car, brandId: null, modelId: null, customBrand: 'Marca Fictícia', customModel: 'Modelo Fictício' }).success).toBe(true);
  });

  it('"Outros" exige descrição', () => {
    const other = { ...car, vehicleTypeCode: 'other', brandId: null, modelId: null, customBrand: 'X', customModel: 'Y' };
    expect(issue(other, 'otherTypeDescription')).toBe('Descreva o tipo de veículo.');
    expect(schema.safeParse({ ...other, otherTypeDescription: 'Quadriciclo' }).success).toBe(true);
  });

  it('placas: antiga, Mercosul e vazia aceitas; inválida recusada', () => {
    expect(schema.safeParse({ ...car, licensePlate: fakePlate({ format: 'old', seed: 1 }).formatted }).success).toBe(true);
    expect(schema.safeParse({ ...car, licensePlate: fakePlate({ format: 'mercosul', seed: 2 }).value }).success).toBe(true);
    expect(schema.safeParse({ ...car, licensePlate: '' }).success).toBe(true);
    expect(issue({ ...car, licensePlate: 'ZZ-12345' }, 'licensePlate')).toMatch(/Placa inválida/);
  });

  it('quilometragem não pode ser negativa nem fracionada; aceita pontos de milhar', () => {
    expect(issue({ ...car, odometer: '-5' }, 'odometer')).toMatch(/inteiro, sem negativos/);
    expect(issue({ ...car, odometer: '10,5' }, 'odometer')).toMatch(/inteiro/);
    expect(schema.safeParse({ ...car, odometer: '25.000' }).success).toBe(true);
    expect(parseKm('25.000')).toBe(25000);
    expect(schema.safeParse({ ...car, odometer: '0' }).success).toBe(true);
  });

  it('na edição a quilometragem não é exigida', () => {
    expect(buildVehicleSchema(2026, { requireOdometer: false }).safeParse({ ...car, odometer: '' }).success).toBe(true);
  });

  it('faixas de ano de fabricação e ano/modelo', () => {
    expect(issue({ ...car, manufactureYear: '1899' }, 'manufactureYear')).toMatch(/entre 1900 e 2027/);
    expect(issue({ ...car, manufactureYear: '2028' }, 'manufactureYear')).toMatch(/entre 1900 e 2027/);
    expect(issue({ ...car, manufactureYear: '20' }, 'manufactureYear')).toBe('Informe o ano com 4 dígitos.');
    expect(schema.safeParse({ ...car, modelYear: '2021' }).success).toBe(true);
    expect(issue({ ...car, modelYear: '2022' }, 'modelYear')).toMatch(/ano\/modelo/);
    expect(issue({ ...car, modelYear: '2019' }, 'modelYear')).toMatch(/ano\/modelo/);
  });
});

describe('conversão do formulário', () => {
  it('normaliza a placa e descarta o texto manual quando há catálogo', () => {
    const out = schema.parse({ ...car, licensePlate: 'zzz-1234', customBrand: 'sobra', usageType: 'work' });
    expect(toVehicleInput(out)).toMatchObject({
      brandId: 'brand-1',
      customBrand: null,
      modelId: 'model-1',
      customModel: null,
      licensePlate: 'ZZZ1234',
      manufactureYear: 2020,
      modelYear: null,
      otherTypeDescription: null,
      usageType: 'work',
    });
  });

  it('marca manual força modelo manual', () => {
    const out = schema.parse({ ...car, brandId: null, modelId: 'model-1', customBrand: 'Marca', customModel: 'Modelo' });
    expect(toVehicleInput(out)).toMatchObject({ brandId: null, customBrand: 'Marca', modelId: null, customModel: 'Modelo' });
  });

  it('veículo salvo volta ao formulário com placa formatada', () => {
    const values = vehicleToFormValues({
      id: 'v', vehicleTypeId: 't', typeCode: 'car', typeName: 'Carro', otherTypeDescription: null,
      brandId: 'b', brandName: 'Marca', customBrand: null, modelId: null, modelName: null, customModel: 'Modelo',
      manufactureYear: 2020, modelYear: 2021, engineDescription: null, licensePlate: 'ZZZ1234',
      currentOdometer: 1000, usageType: 'app_driver', photoPath: null, createdAt: '2026-12-06T00:00:00Z',
    });
    expect(values).toMatchObject({ licensePlate: 'ZZZ-1234', modelYear: '2021', usageType: null, customModel: 'Modelo' });
  });
});

describe('exibição', () => {
  it('título: catálogo tem prioridade sobre o manual', () => {
    expect(vehicleTitle({ brandName: 'Volkswagen', modelName: 'Gol', customBrand: 'x' })).toBe('Volkswagen Gol');
    expect(vehicleTitle({ customBrand: 'Marca Fictícia', customModel: 'Modelo Fictício' })).toBe('Marca Fictícia Modelo Fictício');
    expect(vehicleTitle({})).toBe('Veículo');
  });

  it('tipo, ano, km e uso', () => {
    expect(vehicleTypeLabel('other', 'Outro', 'Quadriciclo')).toBe('Quadriciclo');
    expect(vehicleTypeLabel('car', 'Carro', null)).toBe('Carro');
    expect(yearLabel(2020, 2021)).toBe('2020/2021');
    expect(yearLabel(2020, null)).toBe('2020');
    expect(formatKm(25000)).toBe('25.000 km');
    expect(formatKm(null)).toBe('');
    expect(usageLabel('personal')).toBe('Pessoal');
    expect(usageLabel('work')).toBe('Profissional');
    expect(usageLabel(null)).toBe('');
  });

  it('aviso de exclusão lista o que será removido', () => {
    expect(deletionWarning({ maintenances: 2, reminders: 1, files: 0 })).toBe(
      'Serão removidos também: 2 manutenções, 1 lembrete, 0 fotos e notas fiscais. Esta ação não pode ser desfeita.',
    );
  });
});

describe('compressão de imagem', () => {
  it('reduz só o lado maior quando passa do limite', () => {
    expect(resizeTarget(4000, 3000, 1024)).toEqual({ width: 1024 });
    expect(resizeTarget(3000, 4000, 1024)).toEqual({ height: 1024 });
    expect(resizeTarget(800, 600, 1024)).toBeNull();
  });

  it('desce a qualidade em passos até caber; para quando acaba', () => {
    expect(nextQualityStep(100_000, 150_000, 0)).toBeNull();
    expect(nextQualityStep(200_000, 150_000, 0)).toBe(1);
    expect(nextQualityStep(200_000, 150_000, QUALITY_STEPS.length - 1)).toBeNull();
  });
});
