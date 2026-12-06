/**
 * Sugestão de km a partir do texto lido de uma foto do painel (seção 10.5).
 * Recurso secundário: só sugere, o usuário confirma, e a validação de km
 * estritamente crescente continua valendo no formulário e no banco.
 *
 * Regras:
 * - Considera números de 3 a 7 dígitos (aceita "25.430" e "025 430").
 * - Ignora horas ("12:45"), temperaturas e números grudados em km/h, rpm, °.
 * - Com o último km conhecido, prefere o menor candidato acima dele
 *   (o mais plausível); sem candidato acima, não sugere nada.
 * - Sem último km, só sugere se houver um único candidato.
 */
export function parseOdometer(text: string, lastOdometer?: number | null): number | undefined {
  const candidates = new Set<number>();
  const pattern = /(\d{1,3}(?:[.\s]\d{3})+|\d{3,7})(?!\s*(?:km\/h|rpm|°|:|\d))/gi;
  for (const line of text.split(/\r?\n/)) {
    if (/\d{1,2}:\d{2}/.test(line) && !/km/i.test(line)) continue; // relógio
    for (const match of line.matchAll(pattern)) {
      const digits = (match[1] ?? '').replace(/[.\s]/g, '');
      if (digits.length < 3 || digits.length > 7) continue;
      const before = line.slice(0, match.index ?? 0);
      if (/[:\d]$/.test(before)) continue;
      candidates.add(Number(digits));
    }
  }
  const values = [...candidates].filter((n) => Number.isFinite(n) && n > 0);
  if (lastOdometer !== null && lastOdometer !== undefined) {
    const above = values.filter((n) => n > lastOdometer).sort((a, b) => a - b);
    return above[0];
  }
  return values.length === 1 ? values[0] : undefined;
}
