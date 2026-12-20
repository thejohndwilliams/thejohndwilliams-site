import { wilson } from '../../../utils/wilson';

/** Wilson 95 percent interval. Same formula as src/utils/wilson.ts, z = 1.96. */
export function wilson95(k: number, n: number): [number, number] {
  return wilson(k, n, 1.96);
}

export function accuracy(k: number, n: number): number | null {
  if (n <= 0) return null;
  return k / n;
}
