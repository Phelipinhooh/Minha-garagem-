import { parseInvoice, parseMoneyBR, type InvoiceDraft } from './parseInvoice';

/**
 * Leitura por tipo de documento (cupom fiscal, NFC-e, DANFE) em cima do
 * parser genérico. Princípios: só sugere; número que não passa na validação
 * (dígito verificador do CNPJ e da chave de acesso) não vira sugestão; dados
 * pessoais (CPF) nunca são extraídos; itens de DANFE ficam para revisão manual.
 */
export type DocumentKind = 'danfe' | 'nfce' | 'cupom' | 'desconhecido';

export interface DocumentDraft extends InvoiceDraft {
  kind: DocumentKind;
  /** CNPJ do emitente (14 dígitos), só quando o dígito verificador confere. */
  cnpj?: string;
  /** Chave de acesso (44 dígitos) quando lida por inteiro; `accessKeyValid` diz se o DV confere. */
  accessKey?: string;
  accessKeyValid?: boolean;
  /** Valores de total vistos nesta leitura (palavra TOTAL, VALOR A PAGAR, linha da forma de pagamento); usados para votar entre passadas. */
  totalVotes: number[];
  /** Campos que o leitor não conseguiu preencher, para avisar o usuário. */
  missing: string[];
}

/** Troca letras que o OCR confunde com dígitos, só dentro de sequências numéricas. */
export function fixDigits(text: string): string {
  return text
    .replace(/[OoQDU]/g, '0')
    .replace(/[IlLi|!]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss$]/g, '5')
    .replace(/[Bb]/g, '8')
    .replace(/[Gg]/g, '6');
}

export function isValidCnpj(digits: string): boolean {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1+$/.test(digits)) return false;
  const dv = (len: number) => {
    let weight = len - 7;
    let sum = 0;
    for (let i = 0; i < len; i++) {
      sum += Number(digits[i]) * weight--;
      if (weight < 2) weight = 9;
    }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(digits[12]) && dv(13) === Number(digits[13]);
}

/** DV da chave de acesso da NF-e/NFC-e (módulo 11, pesos 2 a 9). */
export function isValidAccessKey(key: string): boolean {
  if (!/^\d{44}$/.test(key)) return false;
  let weight = 2;
  let sum = 0;
  for (let i = 42; i >= 0; i--) {
    sum += Number(key[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const r = sum % 11;
  const dv = r < 2 ? 0 : 11 - r;
  return dv === Number(key[43]);
}

function findCnpj(lines: string[]): string | undefined {
  // Linha com "CNPJ": os 14 dígitos podem vir com espaços/pontuação e letras trocadas.
  for (const line of lines) {
    const m = line.match(/CNPJ\s*[:.]?\s*([0-9OoQDIlSsBZ][0-9OoQDIlSsBZ .\-/,]{12,24})/i);
    if (!m) continue;
    const digits = fixDigits(m[1]!).replace(/\D/g, '').slice(0, 14);
    if (isValidCnpj(digits)) return digits;
  }
  return undefined;
}

/** Só tokens majoritariamente numéricos entram (evita transformar "ACESSO" em dígitos). */
function numericDigits(line: string): string {
  return line
    .split(/\s+/)
    .filter((t) => t.length > 0 && t.length <= 8 && (t.match(/\d/g)?.length ?? 0) >= Math.ceil(t.length / 2))
    .map((t) => fixDigits(t).replace(/\D/g, ''))
    .join('');
}

function findAccessKey(text: string): { key: string; valid: boolean } | undefined {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    // A chave costuma ocupar uma linha (grupos de 4) ou duas.
    const digits = numericDigits(lines[i] ?? '') + numericDigits(lines[i + 1] ?? '');
    for (let start = 0; start + 44 <= digits.length && start < 12; start++) {
      const key = digits.slice(start, start + 44);
      if (isValidAccessKey(key)) return { key, valid: true };
    }
  }
  return undefined;
}

/** Valor da linha da forma de pagamento (Dinheiro, Cartão, Crédito...): corrobora o total. */
function paymentAmount(lines: string[]): number | undefined {
  for (const line of lines) {
    const m = line.match(/^(?:DINHEIRO|CART[AÃ]O\b.*|CR[EÉ]DITO|D[EÉ]BITO|PIX|CT\s+CR[EÉ]DITO)\s+(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\s?\d{2})\s*$/i);
    const value = m?.[1] ? parseMoneyBR(m[1].replace(/\s/g, '')) : undefined;
    if (value !== undefined) return value;
  }
  return undefined;
}

/** NFC-e: o que vale é o VALOR A PAGAR (já com descontos), não o VALOR TOTAL dos itens. */
function amountToPay(lines: string[]): number | undefined {
  for (let i = 0; i < lines.length; i++) {
    if (!/VALOR\s+[AÀ]\s+PAGAR/i.test(lines[i] ?? '')) continue;
    const same = lines[i]!.match(/(\d{1,3}(?:\.\d{3})*,\s?\d{2})\s*$/);
    const next = lines[i + 1]?.match(/^(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\s?\d{2})\s*$/);
    const raw = same?.[1] ?? next?.[1];
    const value = raw ? parseMoneyBR(raw.replace(/\s/g, '')) : undefined;
    if (value !== undefined) return value;
  }
  return undefined;
}

function detectKind(text: string): DocumentKind {
  if (/DANFE|CHAVE\s+DE\s+ACESSO\s+DA\s+NF/i.test(text)) return 'danfe';
  if (/NFC-?E|CONSUMIDOR\s+N[AÃ]O\s+IDENTIFICADO|CONSULTE\s+PELA\s+CHAVE/i.test(text)) return 'nfce';
  if (/CUPOM\s+FISCAL/i.test(text)) return 'cupom';
  return 'desconhecido';
}

export function parseDocument(text: string): DocumentDraft {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const kind = detectKind(text);
  const base = parseInvoice(text);
  const key = kind === 'cupom' ? undefined : findAccessKey(text);
  const toPay = kind === 'nfce' ? amountToPay(lines) : undefined;
  const paid = paymentAmount(lines);
  const cnpj = findCnpj(lines);
  const draft: DocumentDraft = {
    ...base,
    kind,
    cnpj,
    accessKey: key?.key,
    accessKeyValid: key ? key.valid : undefined,
    totalVotes: [],
    missing: [],
  };
  if (toPay !== undefined) draft.totalAmount = toPay;
  draft.totalVotes = [draft.totalAmount, paid].filter((v): v is number => v !== undefined);
  if (draft.totalAmount === undefined && paid !== undefined) draft.totalAmount = paid;
  // DANFE: a tabela de itens é pequena demais para o OCR do navegador; fica para revisão manual.
  if (kind === 'danfe') draft.items = [];
  if (!draft.issuerName) draft.missing.push('emitente');
  if (!draft.date) draft.missing.push('data');
  if (draft.totalAmount === undefined) draft.missing.push('total');
  if (draft.items.length === 0) draft.missing.push('itens');
  return draft;
}

/**
 * Junta leituras de passadas diferentes do OCR (modos de página/pré-processamento
 * distintos erram em lugares diferentes). Para cada campo vale a primeira
 * leitura que o trouxe, na ordem recebida; chave e CNPJ só entram validados.
 */
export function mergeDocuments(drafts: DocumentDraft[]): DocumentDraft {
  const first = <T>(pick: (d: DocumentDraft) => T | undefined): T | undefined => {
    for (const d of drafts) {
      const v = pick(d);
      if (v !== undefined) return v;
    }
    return undefined;
  };
  const kinds = drafts.map((d) => d.kind).filter((k) => k !== 'desconhecido');
  const kind = kinds[0] ?? 'desconhecido';
  const items = kind === 'danfe' ? [] : drafts.reduce<DocumentDraft['items']>((best, d) => (d.items.length > best.length ? d.items : best), []);
  const merged: DocumentDraft = {
    kind,
    issuerName: first((d) => d.issuerName),
    date: first((d) => d.date),
    totalAmount: first((d) => d.totalAmount),
    brand: first((d) => d.brand),
    cnpj: first((d) => d.cnpj),
    accessKey: first((d) => d.accessKey),
    accessKeyValid: first((d) => d.accessKeyValid),
    items,
    totalVotes: drafts.flatMap((d) => d.totalVotes),
    missing: [],
  };
  // Total: vale o valor que mais passadas/linhas confirmam; empate fica com a primeira leitura.
  const tally = new Map<number, number>();
  for (const v of merged.totalVotes) tally.set(v, (tally.get(v) ?? 0) + 1);
  let bestCount = 0;
  for (const [v, c] of tally) if (c > bestCount) { merged.totalAmount = v; bestCount = c; }
  if (!merged.issuerName) merged.missing.push('emitente');
  if (!merged.date) merged.missing.push('data');
  if (merged.totalAmount === undefined) merged.missing.push('total');
  if (merged.items.length === 0) merged.missing.push('itens');
  return merged;
}
