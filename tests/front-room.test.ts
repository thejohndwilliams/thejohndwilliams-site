import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FRONT_ROOM } from '../src/data/front-room';
import { bodyOf } from '../src/data/bodies';
import { arrivalTones } from '../src/scripts/arrive';
import { getPhotoBySlug } from '../src/data/photography';
import { photoTiers } from '../src/utils/photo-src';

// The front room and its one step back (owner roadmap, 2026-12-28).
describe('the front room', () => {
  const files = FRONT_ROOM.flatMap((r) => r.files);
  it('hangs 8 to 14 photographs that stand alone, each once, none from a body of work', () => {
    expect(files.length).toBeGreaterThanOrEqual(8);
    expect(files.length).toBeLessThanOrEqual(14);
    expect(new Set(files).size).toBe(files.length);
    for (const f of files) { expect(getPhotoBySlug(f), f).toBeTruthy(); expect(bodyOf(f), f).toBeUndefined(); }
  });
  it('pairs only tall photographs, and gives every other one its own screen', () => {
    for (const row of FRONT_ROOM) {
      expect(row.files.length).toBe(row.hang === 'pair' ? 2 : 1);
      if (row.hang === 'pair') for (const f of row.files) { const { hero } = photoTiers(f); expect(hero.w / hero.h, f).toBeLessThan(1); }
    }
  });
  it('passes old gallery addresses on to the archive', () => {
    const src = readFileSync('src/scripts/front-room.ts', 'utf8');
    expect(src).toContain('/photography/archive/${search}${hash}');
  });
  it('no page closes on a photograph another page opens or closes on', () => {
    const footer = readFileSync('src/components/Footer.astro', 'utf8');
    const closes = [...footer.matchAll(/'\/([\w-]+)': '([\w-]+)'/g)].map((m) => m[2]);
    expect(closes.length).toBe(5);
    const opens = ['7r52326', 'img-1066', 'dsc-0014', 'dscf0850', 'img-3094', '7r50674-enhanced-sr'];
    const all = [...closes, ...opens, 'gv-3b61b429'];
    expect(new Set(all).size).toBe(all.length);
    for (const c of [...closes, ...opens]) expect(files).not.toContain(c);
  });
});

describe('a photograph arrives by its own light', () => {
  const alpha = (t: Uint32Array, L: number) => (t[L * 2] >>> 24) / 255;
  it('starts black, ends clear, and the highlights are always ahead of the shadows', () => {
    expect(alpha(arrivalTones(0), 100)).toBe(1);
    expect(Math.max(...arrivalTones(1))).toBe(0);
    for (const t of [0.2, 0.4, 0.6, 0.8]) {
      const v = arrivalTones(t);
      expect(alpha(v, 90)).toBeLessThanOrEqual(alpha(v, 50));
      expect(alpha(v, 50)).toBeLessThanOrEqual(alpha(v, 10));
    }
    expect(alpha(arrivalTones(0.4), 90)).toBeLessThan(0.3);
    expect(alpha(arrivalTones(0.4), 10)).toBe(1);
  });
});
