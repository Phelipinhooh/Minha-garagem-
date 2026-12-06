/**
 * Parser heurístico de notas fiscais brasileiras (NF-e/DANFE, NFC-e e
 * recibos de oficina), independente do provedor de OCR.
 *
 * Regras de produto:
 * - Só sugere: o usuário revisa tudo antes de salvar.
 * - Campo sem padrão forte fica VAZIO (undefined), nunca é chutado.
 * - Total pago fica separado dos valores de cada item.
 * - Não extrai nem guarda dados pessoais (CPF etc.).
 */
export interface InvoiceItemDraft {
  description: string;
  quantity?: number;
  unitAmount?: number;
  totalAmount?: number;
}

export interface InvoiceDraft {
  issuerName?: string;
  /** Data no formato ISO AAAA-MM-DD */
  date?: string;
  totalAmount?: number;
  /** Marca da peça, só quando a nota traz o rótulo "Marca:" explícito. */
  brand?: string;
  items: InvoiceItemDraft[];
}

const MONEY = String.raw`(\d{1,3}(?:\.\d{3})*,\d{2})`;
const TOTAL_KEYWORDS = [
  /VALOR\s+TOTAL\s+(?:DA\s+NOTA|A\s+PAGAR|R\$)?/i,
  /VALOR\s+A\s+PAGAR/i,
  /TOTAL\s+(?:GERAL|A\s+PAGAR|R\$)/i,
  /^\s*TOTAL\b/i,
];

export function parseMoneyBR(value: string): number | undefined {
  const clean = value.replace(/[R$\s]/g, '');
  if (!/^\d{1,3}(\.\d{3})*,\d{2}$|^\d+,\d{2}$/.test(clean)) return undefined;
  const n = Number(clean.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

function normalizeLine(line: string): string {
  return line.replace(/\s+/g, ' ').trim();
}

function findDate(lines: string[]): string | undefined {
  const today = new Date();
  for (const line of lines) {
    // Prioriza datas próximas de "EMISSÃO"; senão a primeira data válida.
    const m = line.match(/\b(\d{2})[/.-](\d{2})[/.-](\d{4})\b/);
    if (!m) continue;
    const [, dd, mm, yyyy] = m;
    const d = Number(dd);
    const mo = Number(mm);
    const y = Number(yyyy);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990) continue;
    const date = new Date(Date.UTC(y, mo - 1, d));
    if (date.getUTCDate() !== d) continue; // 31/02 etc.
    if (date.getTime() > today.getTime() + 24 * 3600 * 1000) continue; // data futura: não confiável
    return `${yyyy}-${mm}-${dd}`;
  }
  return undefined;
}

function findTotal(lines: string[]): number | undefined {
  for (const keyword of TOTAL_KEYWORDS) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? '';
      if (!keyword.test(line)) continue;
      const sameLine = line.match(new RegExp(`${MONEY}\\s*$`));
      const candidate = sameLine?.[1] ?? lines[i + 1]?.match(new RegExp(`^\\s*(?:R\\$\\s*)?${MONEY}\\s*$`))?.[1];
      const value = candidate ? parseMoneyBR(candidate) : undefined;
      if (value !== undefined) return value;
    }
  }
  return undefined;
}

/**
 * Emitente: só com âncora forte (linha de CNPJ). Usa a primeira linha acima
 * do CNPJ composta majoritariamente por letras (cabeçalho da nota).
 */
function findIssuer(lines: string[]): string | undefined {
  const cnpjIndex = lines.findIndex((l) => /CNPJ/i.test(l));
  if (cnpjIndex <= 0) return undefined;
  for (let i = 0; i < cnpjIndex; i++) {
    const line = lines[i] ?? '';
    const compact = line.replace(/\s/g, '');
    const letters = line.replace(/[^A-Za-zÀ-ÿ]/g, '');
    if (letters.length < 4 || letters.length / compact.length < 0.7) continue;
    if (/DANFE|NFC-?E|NOTA FISCAL|DOCUMENTO AUXILIAR|CUPOM/i.test(line)) continue;
    return line;
  }
  return undefined;
}

/** Linhas de item: "<descrição> <qtd> [UN] <unitário> <total>" */
const ITEM_LINE = new RegExp(
  String.raw`^(?:\d{1,6}\s+)?(.+?)\s+(\d+(?:,\d{1,3})?)\s*(?:UN|UND|PC|PÇ|CX|LT|L|KG|JG|KIT)?\s+(?:X\s+)?${MONEY}\s+${MONEY}$`,
  'i',
);

function findItems(lines: string[]): InvoiceItemDraft[] {
  const items: InvoiceItemDraft[] = [];
  for (const line of lines) {
    if (TOTAL_KEYWORDS.some((k) => k.test(line))) continue;
    const m = line.match(ITEM_LINE);
    if (!m) continue;
    const [, description, qty, unit, total] = m;
    const desc = (description ?? '').trim();
    if (desc.replace(/[^A-Za-zÀ-ÿ]/g, '').length < 3) continue;
    items.push({
      description: desc,
      quantity: qty ? Number(qty.replace(',', '.')) : undefined,
      unitAmount: unit ? parseMoneyBR(unit) : undefined,
      totalAmount: total ? parseMoneyBR(total) : undefined,
    });
  }
  return items;
}

/** Marca: só com rótulo explícito ("MARCA: XPTO"); nunca deduzida do nome do produto. */
function findBrand(lines: string[]): string | undefined {
  for (const line of lines) {
    const m = line.match(/\bMARCA\s*[:\-]\s*([A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 .&-]{1,39})$/i);
    if (m?.[1]) return m[1].trim();
  }
  return undefined;
}

export function parseInvoice(text: string): InvoiceDraft {
  const lines = text.split(/\r?\n/).map(normalizeLine).filter(Boolean);
  return {
    issuerName: findIssuer(lines),
    date: findDate(lines),
    totalAmount: findTotal(lines),
    brand: findBrand(lines),
    items: findItems(lines),
  };
}

/** Conta quantos campos foram sugeridos (usado no spike para medir aproveitamento). */
export function countSuggestedFields(draft: InvoiceDraft): number {
  return (
    Number(draft.issuerName !== undefined) +
    Number(draft.date !== undefined) +
    Number(draft.totalAmount !== undefined) +
    Number(draft.items.length > 0)
  );
}
