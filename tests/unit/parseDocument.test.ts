import { grayToRgba, normalizeBackground, preprocessGray, rgbaToGray, sauvola, stretchContrast } from '@/domain/ocr/imageOps';
import { fixDigits, isValidAccessKey, isValidCnpj, mergeDocuments, parseDocument } from '@/domain/ocr/parseDocument';

/** Chave sintética de 44 dígitos com DV correto (módulo 11). */
function syntheticKey(base43: string): string {
  let weight = 2;
  let sum = 0;
  for (let i = 42; i >= 0; i--) {
    sum += Number(base43[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const r = sum % 11;
  return base43 + String(r < 2 ? 0 : 11 - r);
}
const KEY = syntheticKey('3521031122233300018155001000000123100000123');
const grouped = KEY.replace(/(\d{4})/g, '$1 ').trim();

describe('validadores', () => {
  it('CNPJ: dígito verificador', () => {
    expect(isValidCnpj('11222333000181')).toBe(true);
    expect(isValidCnpj('11222333000182')).toBe(false);
    expect(isValidCnpj('00000000000000')).toBe(false);
  });
  it('chave de acesso: módulo 11', () => {
    expect(isValidAccessKey(KEY)).toBe(true);
    expect(isValidAccessKey(KEY.slice(0, 43) + String((Number(KEY[43]) + 1) % 10))).toBe(false);
    expect(isValidAccessKey('123')).toBe(false);
  });
  it('fixDigits troca letras confundidas com dígitos', () => {
    expect(fixDigits('1O2lS')).toBe('10215');
  });
});

describe('parseDocument', () => {
  it('cupom fiscal matricial: emitente, CNPJ validado, data, total e pagamento', () => {
    const d = parseDocument(
      ['LOJA MODELO FICTICIA LTDA', 'RUA FICTICIA, 10', 'CNPJ: 11. 222. 333/000 1-81', '10/07/2019 20:11:10V CCF:000001', 'CUPOM FISCAL', 'TOTAL R$ 6,00', 'Cartao Credito 6,00'].join('\n'),
    );
    expect(d).toMatchObject({ kind: 'cupom', issuerName: 'LOJA MODELO FICTICIA LTDA', cnpj: '11222333000181', date: '2019-07-10', totalAmount: 6 });
    expect(d.accessKey).toBeUndefined();
    expect(d.missing).toContain('itens');
  });

  it('CNPJ com dígito errado do OCR não vira sugestão', () => {
    expect(parseDocument('LOJA FICTICIA\nCNPJ: 11.222.333/0001-82\nCUPOM FISCAL').cnpj).toBeUndefined();
  });

  it('NFC-e: o total é o VALOR A PAGAR, não o valor dos itens', () => {
    const d = parseDocument(
      ['AUTO PECAS MODELO', 'CNPJ: 11.222.333/0001-81', 'DOCUMENTO AUXILIAR DA NOTA FISCAL DE CONSUMIDOR ELETRONICA', 'VALOR TOTAL R$ 25,00', 'Descontos R$ -5,00', 'VALOR A PAGAR R$ 20,00', 'CONSUMIDOR NAO IDENTIFICADO', 'Data de Autorizacao 17/09/2025 16:07:44'].join('\n'),
    );
    expect(d).toMatchObject({ kind: 'nfce', totalAmount: 20, date: '2025-09-17' });
  });

  it('DANFE: lê a chave de acesso (grupos de 4, letras trocadas) e deixa os itens para revisão manual', () => {
    const noisy = grouped.replace('0', 'O').replace('1', 'I');
    const d = parseDocument(['DANFE', 'CHAVE DE ACESSO DA NF-E', noisy, 'DADOS DOS PRODUTOS', 'Amortecedor Dianteiro 1,00 150,00 150,00'].join('\n'));
    expect(d.kind).toBe('danfe');
    expect(d.accessKey).toBe(KEY);
    expect(d.accessKeyValid).toBe(true);
    expect(d.items).toEqual([]);
    expect(d.missing).toContain('itens');
  });

  it('não extrai CPF nem inventa campos', () => {
    const d = parseDocument('CUPOM FISCAL\nCPF: 123.456.789-09 CLIENTE FULANO');
    expect(JSON.stringify(d)).not.toMatch(/12345678909|FULANO/);
    expect(d.missing).toEqual(expect.arrayContaining(['emitente', 'data', 'total']));
  });
});

describe('mergeDocuments', () => {
  it('vota o total entre passadas e ignora uma leitura isolada errada', () => {
    const a = parseDocument('LOJA FICTICIA\nCUPOM FISCAL\nTOTAL R$ 51,00\nCartao Credito 57,00');
    const b = parseDocument('CUPOM FISCAL\nTOTAL R$ 57,00');
    expect(mergeDocuments([a, b]).totalAmount).toBe(57);
  });
  it('completa campos que a primeira passada não leu', () => {
    const a = parseDocument('CUPOM FISCAL\nTOTAL R$ 9,90');
    const b = parseDocument('LOJA FICTICIA\nCNPJ: 11.222.333/0001-81\n01/02/2024\nCUPOM FISCAL');
    expect(mergeDocuments([a, b])).toMatchObject({ totalAmount: 9.9, date: '2024-02-01', issuerName: 'LOJA FICTICIA', cnpj: '11222333000181' });
  });
});

describe('imageOps', () => {
  it('RGBA ↔ cinza', () => {
    const gray = rgbaToGray(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]));
    expect([...gray]).toEqual([255, 0]);
    expect([...grayToRgba(gray)]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
  });
  it('normaliza fundo desigual e binariza texto escuro sobre fundo amarelo/sombra', () => {
    const w = 120;
    const h = 60;
    const img = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) img[y * w + x] = 120 + Math.round((x / w) * 100); // gradiente de sombra
    for (let x = 20; x < 100; x += 6) for (let y = 25; y < 35; y++) img[y * w + x] = 20 + Math.round((x / w) * 40); // "traços"
    const flat = normalizeBackground(img, w, h);
    expect(flat[5 * w + 5]).toBeGreaterThan(200);
    expect(flat[5 * w + 110]).toBeGreaterThan(200); // fundo uniforme nos dois lados
    const bin = preprocessGray(img, w, h, { binarize: true });
    expect(bin[30 * w + 20]).toBe(0);
    expect(bin[5 * w + 110]).toBe(255);
    expect(stretchContrast(new Uint8Array([100, 100, 100]))).toEqual(new Uint8Array([100, 100, 100]));
    expect(sauvola(new Uint8Array(9).fill(200), 3, 3)).toHaveLength(9);
  });
});
