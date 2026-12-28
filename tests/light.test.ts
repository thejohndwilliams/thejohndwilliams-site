import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { BODIES } from '../src/data/bodies';
import { HOURS } from '../src/data/hours';
import { LIGHTS } from '../src/data/light';
import { getPhotoBySlug } from '../src/data/photography';
import { photoTiers } from '../src/utils/photo-src';

// The light itself (owner roadmap 3, 2026-12-28): one light followed through a day.
describe('the light itself', () => {
  const page = readFileSync('src/pages/the-light-itself.astro', 'utf8');

  it('is one day in the order of the clock, with the hours the rest of the site gives', () => {
    const clock = LIGHTS.map((l) => l.taken.slice(11));
    expect(clock).toEqual([...clock].sort());
    const known = new Map([...BODIES.flatMap((b) => b.plates.map((p) => [p.file, p.taken] as const)), ...HOURS.map((h) => [h.photo, h.taken] as const)]);
    for (const l of LIGHTS) expect(known.get(l.photo), l.photo).toBe(l.taken);
  });

  it('shows photographs from the archive, whole, with the light inside the frame', () => {
    for (const { photo, at, r } of LIGHTS) {
      expect(getPhotoBySlug(photo), photo).toBeTruthy();
      expect(photoTiers(photo).hero.w).toBeGreaterThan(1000);
      for (const v of at) { expect(v).toBeGreaterThan(0.05); expect(v).toBeLessThan(0.95); }
      expect(r).toBeLessThan(0.2);
      for (const f of ['', '-s']) {
        const file = `public/images/light/${photo}${f}.jpg`;
        expect(existsSync(file), file).toBe(true);
        const raw = readFileSync(file).toString('latin1');
        expect(raw).toContain('hdrgm:GainMapMax');
        expect(raw).toContain('urn:iso:std:iso:ts:21496');
      }
    }
  });

  it('is a preview: not built for production, not indexed', () => {
    expect(page).toContain("process.env.CF_PAGES === '1' && (process.env.CF_PAGES_BRANCH || 'main') === 'main'");
    expect(page).toContain('noindex');
    expect(readFileSync('dist/sitemap-0.xml', 'utf8')).not.toContain('the-light-itself');
  });

  it('says only its name, the hours and the places', () => {
    const html = readFileSync('dist/the-light-itself/index.html', 'utf8');
    const main = html.slice(html.indexOf('data-light'), html.indexOf('</section>', html.indexOf('data-light')));
    const words = main.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').slice(main.indexOf('>') + 1).trim().split(/\s+/);
    expect(words.length).toBeLessThan(30);
  });
});
