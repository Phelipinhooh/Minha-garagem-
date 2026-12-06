/**
 * Gerador de placas FICTÍCIAS — somente desenvolvimento e testes (seção 8.4).
 *
 * - Gera placas sintaticamente válidas nos formatos antigo e Mercosul.
 * - Toda placa começa com "ZZ" e vem marcada com isFictitious: true.
 * - Não consulta nenhuma base real e não garante ausência de colisão com
 *   placas reais: use apenas em ambientes isolados (local/homologação/testes).
 * - Bloqueado em produção (lança erro) e proibido dentro de src/ pelo lint.
 */
import { appEnv } from '../../src/config/env';
import { formatPlate, type PlateFormat } from '../../src/domain/plate';

export interface FakePlate {
  value: string;
  formatted: string;
  format: PlateFormat;
  isFictitious: true;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** PRNG determinístico simples (mulberry32) para testes reprodutíveis. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function assertNotProduction(env: string = appEnv): void {
  if (env === 'production') {
    throw new Error('Gerador de placas fictícias bloqueado em produção.');
  }
}

export function fakePlate(options: { format?: PlateFormat; seed?: number } = {}): FakePlate {
  assertNotProduction();
  const random = options.seed === undefined ? Math.random : mulberry32(options.seed);
  const letter = () => LETTERS[Math.floor(random() * LETTERS.length)] ?? 'Z';
  const digit = () => String(Math.floor(random() * 10));
  const format: PlateFormat = options.format ?? (random() < 0.5 ? 'old' : 'mercosul');
  const value =
    format === 'old'
      ? `ZZ${letter()}${digit()}${digit()}${digit()}${digit()}`
      : `ZZ${letter()}${digit()}${letter()}${digit()}${digit()}`;
  return { value, formatted: formatPlate(value), format, isFictitious: true };
}

/** Várias placas fictícias distintas (determinísticas a partir da semente). */
export function fakePlates(count: number, seed = 1): FakePlate[] {
  const seen = new Set<string>();
  const plates: FakePlate[] = [];
  for (let i = 0; plates.length < count; i++) {
    const plate = fakePlate({ seed: seed * 7919 + i });
    if (!seen.has(plate.value)) {
      seen.add(plate.value);
      plates.push(plate);
    }
  }
  return plates;
}
