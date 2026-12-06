import { countSuggestedFields, parseInvoice, parseMoneyBR } from '@/domain/ocr/parseInvoice';

// Todas as notas abaixo são FICTÍCIAS (dados sintéticos).
const NOTA_FICTICIA = `
OFICINA MODELO FICTICIA LTDA
CNPJ 00.000.000/0001-00
RUA DOS TESTES, 123 - CIDADE EXEMPLO
RECIBO DE SERVICO
EMISSAO: 14/03/2025 10:42
001 OLEO MOTOR 10W40 SINTETICO 4 UN 42,50 170,00
002 FILTRO DE OLEO 1 UN 38,90 38,90
003 PASTILHA DE FREIO DIANTEIRA 1 UN 129,00 129,00
004 MAO DE OBRA REVISAO 1 UN 120,00 120,00
VALOR TOTAL R$ 457,90
FORMA PAGAMENTO: CARTAO
DOCUMENTO FICTICIO - DADOS SINTETICOS PARA TESTE
`;

describe('parseMoneyBR', () => {
  it.each([
    ['85,90', 85.9],
    ['1.234,56', 1234.56],
    ['R$ 457,90', 457.9],
  ])('converte %s', (input, expected) => {
    expect(parseMoneyBR(input)).toBe(expected);
  });

  it.each(['85.90', 'abc', '12,3', ''])('rejeita %s', (input) => {
    expect(parseMoneyBR(input)).toBeUndefined();
  });
});

describe('parseInvoice', () => {
  it('extrai emitente, data, total e itens de uma nota fictícia', () => {
    const draft = parseInvoice(NOTA_FICTICIA);
    expect(draft.issuerName).toBe('OFICINA MODELO FICTICIA LTDA');
    expect(draft.date).toBe('2025-03-14');
    expect(draft.totalAmount).toBe(457.9);
    expect(draft.items).toHaveLength(4);
    expect(draft.items[0]).toEqual({
      description: 'OLEO MOTOR 10W40 SINTETICO',
      quantity: 4,
      unitAmount: 42.5,
      totalAmount: 170,
    });
    expect(countSuggestedFields(draft)).toBe(4);
  });

  it('mantém o total separado da soma dos itens (sem duplicar)', () => {
    const draft = parseInvoice(NOTA_FICTICIA);
    expect(draft.items.some((i) => i.totalAmount === 457.9)).toBe(false);
  });

  it('não inventa valores quando o texto é ilegível', () => {
    const draft = parseInvoice('@@## ~~ ilegivel %% 12\n--\n');
    expect(draft).toEqual({ issuerName: undefined, date: undefined, totalAmount: undefined, items: [] });
    expect(countSuggestedFields(draft)).toBe(0);
  });

  it('ignora datas inválidas ou futuras', () => {
    expect(parseInvoice('EMISSAO 31/02/2024').date).toBeUndefined();
    expect(parseInvoice('EMISSAO 01/01/2999').date).toBeUndefined();
  });

  it('lê o total na linha seguinte à palavra-chave', () => {
    expect(parseInvoice('TOTAL A PAGAR\nR$ 1.050,00').totalAmount).toBe(1050);
  });

  it('não confunde título do documento com o emitente', () => {
    expect(parseInvoice('DANFE NFC-E\nAUTO PECAS EXEMPLO FICTICIO\nCNPJ 00.000.000/0001-00').issuerName).toBe(
      'AUTO PECAS EXEMPLO FICTICIO',
    );
  });
});

describe('parseInvoice — emitente', () => {
  it('não sugere emitente sem a âncora do CNPJ', () => {
    expect(parseInvoice('AUTO PECAS EXEMPLO FICTICIO\nVALOR TOTAL R$ 10,00').issuerName).toBeUndefined();
  });

  it('prefere o cabeçalho ao endereço quando o CNPJ vem depois do endereço', () => {
    expect(
      parseInvoice('MECANICA FICTICIA DO BAIRRO\nRUA DOS TESTES, 123\nCNPJ 00.000.000/0001-00').issuerName,
    ).toBe('MECANICA FICTICIA DO BAIRRO');
  });
});
