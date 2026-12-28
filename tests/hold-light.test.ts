import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { brightest, lessonZone, shownPart, veilTones } from '../src/scripts/hold-light';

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

  it('from Zone VII keeps every light above it, so a cloud is not full of holes', () => {
    const t = veilTones(70, 1, true);
    for (const L of [65, 80, 100]) expect(alpha(t, L)).toBe(0);
    expect(alpha(t, 40)).toBeCloseTo(0.94, 1);
  });

  it('reads the part of the file a cropped opening shows', () => {
    // A 2:1 photograph in a square hole, hung from its right edge.
    expect(shownPart(2, 1, 1, 0.5)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 1 });
    expect(shownPart(1, 2, 0.5, 0)).toEqual({ x: 0, y: 0, w: 1, h: 0.5 });
  });

  it('the ring teaches with a light there is enough of', () => {
    const w = 100, h = 100;
    const map = new Uint8Array(w * h).fill(20);
    for (let i = 0; i < 100; i += 1) map[i] = 200;
    expect(lessonZone({ w, h, map }, { x: 0, y: 0, w: 1, h: 1 })).toBe(1);
    for (let i = 0; i < 1200; i += 1) map[i] = 160;
    expect(lessonZone({ w, h, map }, { x: 0, y: 0, w: 1, h: 1 })).toBe(8);
  });

  it('asks without words, once a visit, and stops asking once it is answered', () => {
    const src = readFileSync('src/scripts/hold-light.ts', 'utf8');
    expect(src).toContain("aria-label', 'Show the light in this photograph'");
    expect(src).toContain('visit.set(TAUGHT)');
    expect(src).toContain('if (visit.has(KNOWN)) return;');
    expect(src).toContain('if (visit.has(TAUGHT) || still()) return;');
    expect(src).not.toContain('localStorage');
    for (const p of ['src/pages/photography/[slug].astro', 'src/pages/index.astro']) expect(readFileSync(p, 'utf8')).not.toMatch(/press and hold/i);
  });

  it('does not touch the picture itself, and asks nothing of the network', () => {
    const src = readFileSync('src/scripts/hold-light.ts', 'utf8');
    expect(src).not.toMatch(/fetch\(|new Image\(|\.src\s*=[^=]|style\.(opacity|filter)/);
  });
});
