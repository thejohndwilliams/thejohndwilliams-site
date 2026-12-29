import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { FLAMES, second } from '../src/data/fire';

// The light itself (owner roadmap 3, 2026-12-28): one fire, four photographs.
describe('the light itself', () => {
  it('is one fire in the order it burned, on one night', () => {
    const t = FLAMES.map((f) => f.taken);
    expect(t).toEqual([...t].sort());
    expect(new Set(t.map((x) => x.slice(0, 10))).size).toBe(1);
    expect((Date.parse(t.at(-1)!) - Date.parse(t[0])) / 1000).toBe(32);
    expect(second('2017-02-04T23:09:40')).toBe('11:09:40 pm');
    for (const f of FLAMES) for (const w of [1200, 2400]) for (const e of ['avif', 'webp']) expect(existsSync(`public/images/fire/${f.file}-${w}.${e}`)).toBe(true);
  });

  it('is a preview: not built for production, not indexed', () => {
    const page = readFileSync('src/pages/the-light-itself.astro', 'utf8');
    expect(page).toContain("process.env.CF_PAGES === '1' && (process.env.CF_PAGES_BRANCH || 'main') === 'main'");
    expect(page).toContain('noindex');
    expect(readFileSync('dist/sitemap-0.xml', 'utf8')).not.toContain('the-light-itself');
  });

  it('draws nothing: the shader only shows a photograph or holds it back', () => {
    const src = readFileSync('src/scripts/light.ts', 'utf8');
    expect(src).toContain('c*k');
    expect(src).not.toMatch(/uniform float time|Math\.random/);
  });
});
