import { formatDateBR, formatDateTimeBR } from '@/domain/dates';

describe('datas pt-BR (America/Sao_Paulo)', () => {
  it('formata data no fuso de referência', () => {
    // 02:00 UTC ainda é o dia anterior em São Paulo (UTC-3).
    expect(formatDateBR('2026-12-06T02:00:00Z')).toBe('05/12/2026');
    expect(formatDateTimeBR('2026-12-06T15:30:00Z')).toMatch(/06\/12\/2026.*12:30/);
  });

  it('valor inválido ou vazio vira texto vazio', () => {
    expect(formatDateBR('não é data')).toBe('');
    expect(formatDateBR(null)).toBe('');
  });
});
