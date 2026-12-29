import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { LIGHTS } from '../src/data/lights';

// The light itself (owner roadmap 3, 2026-12-28): one night, eight lights.
describe('the light itself', () => {
  it('goes from the sun to light alone, no two of one kind, with the three strongest in the middle', () => {
    expect(LIGHTS).toHaveLength(8);
    expect(new Set(LIGHTS.map((l) => l.says)).size).toBe(8);
    expect(LIGHTS[0].says).toBe('The sun');
    expect(LIGHTS.at(-1)!.says).toBe('Light');
    const names = LIGHTS.map((l) => l.name);
    expect(['firework', 'water', 'lamp'].map((n) => names.indexOf(n))).toEqual([2, 3, 5]);
    for (const l of LIGHTS) {
      expect(l.says.split(' ').length, l.says).toBeLessThanOrEqual(4);
      for (const { stands } of [l.wide, l.tall]) if (typeof stands === 'string') expect(names, l.name).toContain(stands);
    }
  });

  it('has every file, at the size the page says', async () => {
    for (const l of LIGHTS) {
      for (const f of [`${l.name}-small`, `${l.name}-large`]) for (const e of ['avif', 'webp']) expect(existsSync(`public/images/lights/${f}.${e}`), f).toBe(true);
      const { width, height } = await sharp(`public/images/lights/${l.name}-large.webp`).metadata();
      expect([width, height], l.name).toEqual([l.w, l.h]);
    }
  });

  it('is a preview: not built for production, not indexed', () => {
    const page = readFileSync('src/pages/the-light-itself.astro', 'utf8');
    expect(page).toContain("process.env.CF_PAGES === '1' && (process.env.CF_PAGES_BRANCH || 'main') === 'main'");
    expect(page).toContain('noindex');
    expect(readFileSync('dist/sitemap-0.xml', 'utf8')).not.toContain('the-light-itself');
  });
});
