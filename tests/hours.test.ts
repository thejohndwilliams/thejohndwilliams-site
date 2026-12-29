import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { BODIES } from '../src/data/bodies';
import { FIRST, HOURS, hoursAt, nearest } from '../src/data/hours';
import { getPhotoBySlug } from '../src/data/photography';
import exif from '../src/data/photo-exif.json';
import { photoTiers } from '../src/utils/photo-src';

// The hour (owner roadmap 2, stage 2, 2026-12-28).
describe('the hour', () => {
  it('holds photographs from the archive, in the order of the clock, each with both crops', () => {
    expect(hoursAt.map((h) => h.at)).toEqual([...hoursAt.map((h) => h.at)].sort((a, b) => a - b));
    for (const h of HOURS) {
      expect(getPhotoBySlug(h.photo), h.photo).toBeTruthy();
      expect(photoTiers(h.photo).portrait, h.photo).toBeTruthy();
      const { hero, mid } = photoTiers(h.wide ?? h.photo);
      expect(hero.w / hero.h, h.photo).toBeGreaterThan(1.4);
      expect(hero.w).toBeGreaterThanOrEqual(2000);
      expect(mid).toBeTruthy();
    }
  });
  it('gives the day and the minute the records give', () => {
    const hung = new Map(BODIES.flatMap((b) => b.plates.map((p) => [p.file, p.taken] as const)));
    for (const h of HOURS) {
      expect((exif as Record<string, { captureDate?: string }>)[h.photo]?.captureDate, h.photo).toBe(h.taken.slice(0, 10));
      if (hung.has(h.photo)) expect(hung.get(h.photo), h.photo).toBe(h.taken);
    }
  });
  it('goes to the nearest minute, round midnight as well', () => {
    const at = (h: number, m = 0) => nearest(hoursAt, h * 60 + m).photo;
    expect([at(13, 35), at(17, 24), at(23, 59), at(2), at(2, 40), at(5), at(8)]).toEqual([FIRST, 'dscf1088', 'dscf0985', 'dscf0985', 'dscf0458', 'dscf0458', 'dscf1192']);
  });
  it('never leaves more than three hours and a half between the visitor and the photograph', () => {
    for (let m = 0; m < 1440; m += 1) {
      const d = Math.abs(nearest(hoursAt, m).at - m);
      expect(Math.min(d, 1440 - d)).toBeLessThanOrEqual(210);
    }
  });
  it('keeps the first photograph in the markup, with its own minute', () => {
    const page = readFileSync('dist/index.html', 'utf8');
    expect(page).toContain('src="/images/photography/hero/7r52326.webp"');
    expect(page).toMatch(/id="hour"[^>]*>1:35 pm, Texas</);
    expect(HOURS.some((h) => h.photo === FIRST)).toBe(true);
    for (const h of HOURS) if (h.wide) expect(existsSync(`public/images/photography/hero/${h.wide}.avif`)).toBe(true);
  });
});
