import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { BODIES, bodyOf, clock, day, minute, wallOf, years } from '../src/data/bodies';
import { getPhotoBySlug } from '../src/data/photography';
import { photoTiers } from '../src/utils/photo-src';
import exif from '../src/data/photo-exif.json';

// Bodies of work (owner roadmap 2, 2026-12-28).
describe('the bodies of work', () => {
  const plates = BODIES.flatMap((b) => b.plates);
  it('hold photographs from the archive, and none hangs in two', () => {
    const files = plates.map((p) => p.file);
    expect(new Set(files).size).toBe(files.length);
    for (const f of files) expect(getPhotoBySlug(f), f).toBeTruthy();
  });
  it('hang in the order of the clock', () => {
    for (const b of BODIES) {
      const [h, m] = b.plates[0].taken.slice(11).split(':').map(Number);
      const at = b.plates.map((p) => minute(p.taken, h * 60 + m));
      expect(at, b.slug).toEqual([...at].sort((x, y) => x - y));
    }
  });
  it('give each photograph the day its own record gives', () => {
    for (const p of plates) expect((exif as Record<string, { captureDate?: string }>)[p.file]?.captureDate, p.file).toBe(p.taken.slice(0, 10));
  });
  it('open on a wide photograph with a crop for phones, and do not hang it again', () => {
    for (const b of BODIES) {
      const { hero, portrait } = photoTiers(b.opens);
      expect(hero.w).toBeGreaterThan(hero.h);
      expect(portrait, b.opens).toBeTruthy();
      const wall = wallOf(b).flatMap((r) => r.files);
      expect(wall).not.toContain(b.opens);
      expect([...wall, b.opens].sort()).toEqual(b.plates.map((p) => p.file).sort());
      for (const row of wallOf(b)) if (row.hang === 'pair') for (const f of row.files) { const { hero: d } = photoTiers(f); expect(d.w / d.h, f).toBeLessThan(1); }
    }
  });
  it('say only what is known', () => {
    for (const b of BODIES) {
      expect(b.words.split(/\s+/).length, b.slug).toBeLessThanOrEqual(24);
      expect(`${b.title} ${b.words}`).not.toMatch(/[\u2014!]|journey|captur|timeless/i);
    }
  });
  it('tell the time the way a person would', () => {
    expect([clock('2025-08-02T13:35'), clock('2025-10-13T07:48'), clock('2025-07-27T12:05'), clock('2025-07-27T00:05')]).toEqual(['1:35 pm', '7:48 am', '12:05 pm', '12:05 am']);
    expect(day('2025-08-02T13:35')).toBe('August 2');
    expect(bodyOf('dscf0671')?.slug).toBe('after-dark');
    expect(BODIES.map(years)).toEqual(['2025', '2025', '2025', '2023 to 2026']);
  });
  it('show the sky as it was recorded beside the print', () => {
    for (const n of ['recorded', 'printed']) for (const w of [1200, 2400]) for (const e of ['avif', 'webp']) expect(existsSync(`public/images/black-sky/${n}-${w}.${e}`)).toBe(true);
    const page = readFileSync('src/pages/photography/black-sky.astro', 'utf8');
    expect(page).toContain('As the camera recorded it');
    expect(page).toContain('As printed');
  });
});

describe('photographs that left the archive on 2026-12-28', () => {
  const redirects = readFileSync('public/_redirects', 'utf8');
  const gone = redirects.slice(redirects.indexOf('# Roadmap 2'), redirects.indexOf('# Two photographs John finished again')).match(/^\/photography\/([\w-]+) /gm)!.map((l) => l.slice(13).trim());
  it('are out of the data and send their old addresses on', () => {
    expect(gone.length).toBe(29);
    for (const f of gone) { expect(getPhotoBySlug(f), f).toBeUndefined(); expect(redirects).toContain(`/photography/${f}/ /photography/ 301`); }
  });
});
