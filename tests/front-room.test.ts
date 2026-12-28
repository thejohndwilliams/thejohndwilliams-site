import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FRONT_ROOM } from '../src/data/front-room';
import { getPhotoBySlug } from '../src/data/photography';
import { photoTiers } from '../src/utils/photo-src';

// The front room and its one step back (owner roadmap, 2026-12-28).
describe('the front room', () => {
  const files = FRONT_ROOM.flatMap((r) => r.files);
  it('hangs 12 to 20 photographs, each once, all from the archive', () => {
    expect(files.length).toBeGreaterThanOrEqual(12);
    expect(files.length).toBeLessThanOrEqual(20);
    expect(new Set(files).size).toBe(files.length);
    for (const f of files) expect(getPhotoBySlug(f), f).toBeTruthy();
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
    const opens = ['7r52326', 'img-1066', 'dscf0331', 'john-portrait-bw', 'img-3094', '7r50674-enhanced-sr'];
    const all = [...closes, ...opens, 'gv-3b61b429'];
    expect(new Set(all).size).toBe(all.length);
    for (const c of closes) expect(files).not.toContain(c);
  });
});
