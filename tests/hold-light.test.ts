import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { brightest, veilTones } from '../src/scripts/hold-light';

const alpha = (t: Uint32Array, L: number) => (t[L * 2] >>> 24) / 255;

describe('hold a photograph and its light separates (hold-light.ts)', () => {
  it('leaves the chosen zone clear and lets the rest fall to a trace', () => {
    const t = veilTones(70, 1);
    for (const L of [65, 70, 75]) expect(alpha(t, L)).toBe(0);
    for (const L of [0, 20, 50, 90]) expect(alpha(t, L)).toBeCloseTo(0.94, 1);
    // The edge gives way; it does not step.
    expect(alpha(t, 78)).toBeGreaterThan(0.2);
    expect(alpha(t, 78)).toBeLessThan(0.8);
  });

  it('is nothing at all when the photograph is at rest', () => {
    expect(Math.max(...veilTones(70, 0))).toBe(0);
  });

  it('is only ever black: the photograph keeps its own color', () => {
    for (const v of veilTones(40, 1)) expect(v & 0xffffff).toBe(0);
  });

  it('answers a hand on black with the brightest light the frame has', () => {
    expect(brightest([0.9, 0.05, 0, 0, 0, 0.03, 0, 0.019, 0.001, 0, 0])).toBe(7);
    expect(brightest([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toBe(0);
  });

  it('does not touch the picture itself, and asks nothing of the network', () => {
    const src = readFileSync('src/scripts/hold-light.ts', 'utf8');
    expect(src).not.toMatch(/fetch\(|new Image\(|\.src\s*=[^=]|style\.(opacity|filter)/);
  });
});
