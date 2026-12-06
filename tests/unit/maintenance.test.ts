import { addMonthsISO, formatIsoDateBR, isIsoDate, parseDateBR, todayISO } from '@/domain/dates';
import {
  categoryLabel,
  compareMaintenanceDesc,
  formatBRL,
  isOtherCategory,
  moneyToInput,
  parseMoneyInput,
  warrantyEnd,
  warrantyLabel,
} from '@/domain/maintenance';
import { invoiceToForm, ocrExtractedData } from '@/domain/ocr/invoiceToForm';
import { parseInvoice } from '@/domain/ocr/parseInvoice';
import { parseOdometer } from '@/domain/ocr/parseOdometer';
import {
  buildMaintenanceSchema,
  emptyMaintenanceForm,
  toMaintenanceInput,
  type MaintenanceFormValues,
  type MaintenanceSchemaOptions,
} from '@/schemas/maintenance';

const TODAY = '2026-12-06';
const ctx = { lastOdometer: 25000, lastReadingDate: '2026-11-01' };

function form(patch: Partial<MaintenanceFormValues> = {}): MaintenanceFormValues {
  return { ...emptyMaintenanceForm(TODAY), categoryId: 'cat-oleo', itemName: 'Óleo 10W40', odometer: '26.000', ...patch };
}

function errors(values: MaintenanceFormValues, options: MaintenanceSchemaOptions = { today: TODAY, odometerContext: ctx }) {
  const r = buildMaintenanceSchema(options).safeParse(values);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message]));
}

describe('datas ISO', () => {
  it('hoje no fuso de São Paulo', () => {
    expect(todayISO(new Date('2026-12-06T02:00:00Z'))).toBe('2026-12-05');
  });
  it('valida e formata sem deslocar o dia', () => {
    expect(isIsoDate('2025-02-29')).toBe(false);
    expect(formatIsoDateBR('2025-03-14')).toBe('14/03/2025');
    expect(parseDateBR('14/03/2025')).toBe('2025-03-14');
    expect(parseDateBR('31/02/2025')).toBeUndefined();
  });
  it('soma meses respeitando o fim do mês', () => {
    expect(addMonthsISO('2025-01-31', 1)).toBe('2025-02-28');
    expect(addMonthsISO('2025-03-14', 12)).toBe('2026-03-14');
  });
});

describe('valores em reais', () => {
  it.each([
    ['85,90', 85.9],
    ['1.234,56', 1234.56],
    ['R$ 85,90', 85.9],
    ['85', 85],
    ['85.90', 85.9],
  ])('aceita %s', (input, expected) => expect(parseMoneyInput(input)).toBe(expected));
  it.each(['-10', 'abc', '85,999', '1,2,3', ''])('recusa %s', (input) => expect(parseMoneyInput(input)).toBeUndefined());
  it('formata em pt-BR', () => {
    expect(formatBRL(85.9)).toBe('R$ 85,90');
    expect(moneyToInput(457.9)).toBe('457,90');
  });
});

describe('categorias', () => {
  it('"Outros" do sistema exige descrição e aparece com ela', () => {
    expect(isOtherCategory({ name: 'Outros', isSystem: true })).toBe(true);
    expect(isOtherCategory({ name: 'Outros', isSystem: false })).toBe(false);
    expect(categoryLabel('Outros', 'Lavagem')).toBe('Outros: Lavagem');
    expect(categoryLabel('Freios', 'ignorado')).toBe('Freios');
  });
});

describe('garantia', () => {
  it('calcula o vencimento por dias, meses, km ou data informada', () => {
    expect(warrantyEnd({ type: 'days', days: 90 }, '2025-03-14', 26000)).toEqual({ date: '2025-06-12' });
    expect(warrantyEnd({ type: 'months', months: 6 }, '2025-03-14', 26000)).toEqual({ date: '2025-09-14' });
    expect(warrantyEnd({ type: 'odometer', odometer: 10000 }, '2025-03-14', 26000)).toEqual({ km: 36000 });
    expect(warrantyEnd({ type: 'date', expirationDate: '2025-12-01' }, '2025-03-14', 26000)).toEqual({ date: '2025-12-01' });
    expect(warrantyLabel({ type: 'odometer', odometer: 10000 }, '2025-03-14', 26000)).toBe('Garantia até 36.000 km');
    expect(warrantyLabel({ type: null }, '2025-03-14', 26000)).toBe('Sem garantia');
  });
});

describe('ordem do histórico', () => {
  it('mais recente primeiro; no mesmo dia, maior km primeiro', () => {
    const list = [
      { maintenanceDate: '2025-01-01', odometer: 100 },
      { maintenanceDate: '2025-03-01', odometer: 300 },
      { maintenanceDate: '2025-03-01', odometer: 350 },
    ].sort(compareMaintenanceDesc);
    expect(list.map((m) => m.odometer)).toEqual([350, 300, 100]);
  });
});

describe('formulário de manutenção', () => {
  it('aceita um registro válido', () => {
    expect(errors(form())).toEqual({});
  });

  it('exige tipo, peça/serviço, data e km', () => {
    const e = errors(form({ categoryId: '', itemName: '', maintenanceDate: '', odometer: '' }));
    expect(e.categoryId).toBe('Escolha o tipo de manutenção.');
    expect(e.itemName).toBe('Informe a peça ou o serviço.');
    expect(e.maintenanceDate).toBe('Informe a data da manutenção.');
    expect(e.odometer).toBe('Informe a quilometragem do hodômetro.');
  });

  it('"Outros" exige descrição', () => {
    expect(errors(form({ categoryIsOther: true })).customType).toBe('Descreva o tipo de manutenção.');
    expect(errors(form({ categoryIsOther: true, customType: 'Lavagem técnica' }))).toEqual({});
  });

  it.each([
    ['24.900', 'inferior'],
    ['25.000', 'igual'],
  ])('km %s (%s ao último) é recusado com a mensagem padrão', (odometer) => {
    expect(errors(form({ odometer })).odometer).toBe(
      'Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: 25.000 km.',
    );
  });

  it('km negativo ou com texto é recusado', () => {
    expect(errors(form({ odometer: '-5' })).odometer).toBe('A quilometragem deve ser um número inteiro, sem negativos.');
    expect(errors(form({ odometer: '12a' })).odometer).toBe('A quilometragem deve ser um número inteiro, sem negativos.');
  });

  it('data anterior à última leitura fica para o banco validar (retroativa / fora de ordem)', () => {
    expect(errors(form({ maintenanceDate: '2020-01-10', odometer: '10.000' }))).toEqual({});
  });

  it('na edição não há regra de km no cliente', () => {
    expect(errors(form({ odometer: '100' }), { today: TODAY, odometerContext: null })).toEqual({});
  });

  it('data inválida ou futura', () => {
    expect(errors(form({ maintenanceDate: '2026-12-07' })).maintenanceDate).toBe('A data da manutenção não pode ser no futuro.');
    expect(errors(form({ maintenanceDate: '2025-02-30' })).maintenanceDate).toBe('Data inválida.');
  });

  it('valor inválido', () => {
    expect(errors(form({ amount: '85,999' })).amount).toBe('Valor inválido. Use o formato 85,90.');
  });

  it('garantia: prazo, km e data', () => {
    expect(errors(form({ warrantyType: 'days', warrantyValue: '0' })).warrantyValue).toBeDefined();
    expect(errors(form({ warrantyType: 'months', warrantyValue: '121' })).warrantyValue).toBeDefined();
    expect(errors(form({ warrantyType: 'date', warrantyDate: '2026-01-01', maintenanceDate: '2026-02-01' })).warrantyDate).toBe(
      'O vencimento não pode ser antes da manutenção.',
    );
  });

  it('converte para o serviço: só itens selecionados, total separado, vencimento calculado', () => {
    const schema = buildMaintenanceSchema({ today: TODAY, odometerContext: ctx });
    const out = schema.parse(
      form({
        amount: '457,90',
        warrantyType: 'months',
        warrantyValue: '6',
        maintenanceDate: '2026-12-01',
        categoryIsOther: false,
        customType: 'deve sumir',
        items: [
          { key: 'a', selected: true, name: 'OLEO', brand: '', amount: '170,00', quantity: 4 },
          { key: 'b', selected: false, name: 'FILTRO', brand: '', amount: '38,90', quantity: 1 },
        ],
      }),
    );
    const input = toMaintenanceInput(out);
    expect(input.odometer).toBe(26000);
    expect(input.amount).toBe(457.9);
    expect(input.customType).toBeNull();
    expect(input.warrantyMonths).toBe(6);
    expect(input.warrantyExpirationDate).toBe('2027-06-01');
    expect(input.items).toEqual([{ itemName: 'OLEO', itemBrand: null, quantity: 4, totalAmount: 170 }]);
  });
});

// Nota FICTÍCIA (dados sintéticos).
const NOTA = `OFICINA MODELO FICTICIA LTDA
CNPJ 00.000.000/0001-00
EMISSAO: 14/03/2025 10:42
001 OLEO MOTOR 10W40 SINTETICO 4 UN 42,50 170,00
002 FILTRO DE OLEO 1 UN 38,90 38,90
MARCA: LUBRIFICANTE FICTICIO
VALOR TOTAL R$ 208,90`;

describe('OCR da nota → formulário', () => {
  it('preenche oficina, data, total, marca, itens e o nome da peça', () => {
    const s = invoiceToForm(parseInvoice(NOTA), { today: TODAY });
    expect(s.workshopName).toBe('OFICINA MODELO FICTICIA LTDA');
    expect(s.maintenanceDate).toBe('2025-03-14');
    expect(s.amount).toBe('208,90');
    expect(s.itemBrand).toBe('LUBRIFICANTE FICTICIO');
    expect(s.items.map((i) => [i.name, i.amount, i.selected])).toEqual([
      ['OLEO MOTOR 10W40 SINTETICO', '170,00', true],
      ['FILTRO DE OLEO', '38,90', true],
    ]);
    expect(s.itemName).toBe('OLEO MOTOR 10W40 SINTETICO');
    expect(s.fields).toEqual(['workshopName', 'maintenanceDate', 'amount', 'itemBrand', 'items', 'itemName']);
  });

  it('não sobrescreve o nome já digitado e não inventa campos ausentes', () => {
    const s = invoiceToForm(parseInvoice('texto ilegível ### 12'), { today: TODAY, currentItemName: 'Pneu' });
    expect(s.fields).toEqual([]);
    expect(s.itemName).toBeUndefined();
    expect(s.amount).toBeUndefined();
  });

  it('o que é guardado do OCR não contém o texto bruto', () => {
    const data = ocrExtractedData(parseInvoice(NOTA));
    expect(Object.keys(data).sort()).toEqual(['brand', 'date', 'issuerName', 'items', 'totalAmount']);
    expect(JSON.stringify(data)).not.toContain('CNPJ');
  });
});

describe('OCR do hodômetro (sugestão)', () => {
  it('sugere o menor km acima do último registro', () => {
    expect(parseOdometer('ODO 26.430 km\n12:45\n90 km/h', 25000)).toBe(26430);
    expect(parseOdometer('026 430', 25000)).toBe(26430);
  });
  it('não sugere leitura que não seja maior que o último registro', () => {
    expect(parseOdometer('ODO 24.900 km', 25000)).toBeUndefined();
  });
  it('sem último km, só sugere se houver um único candidato', () => {
    expect(parseOdometer('TRIP 123\nODO 45678')).toBeUndefined();
    expect(parseOdometer('ODO 45678')).toBe(45678);
  });
  it('imagem ilegível não sugere nada', () => {
    expect(parseOdometer('~~ ## ..', 1000)).toBeUndefined();
  });
});
