import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { categories } from '../src/data/photography';
import { ONE_LIGHT, TWO_LIGHTS } from '../src/data/series';
import { COURSEWORK, FINDINGS } from '../src/utils/findings';
import { roomLight, tint } from '../src/utils/photo-light';

const files = [...new Set(categories.flatMap((c) => c.images.map((i) => i.file)))];
const built = (path: string) => readFileSync(`dist/${path}index.html`, 'utf8');

describe('round three (2026-12-27): how the site feels', () => {
  it('a jump in the page is an instant jump: the stylesheet makes a bare scrollTo glide', () => {
    for (const f of ['photography-gallery', 'depth-study', 'photo-carry']) {
      expect(readFileSync(`src/scripts/${f}.ts`, 'utf8'), f).not.toMatch(/window\.scrollTo\(\s*0\s*,/);
    }
  });

  it('every finding lights words it contains, and leaves some quiet', () => {
    for (const f of [...FINDINGS, ...COURSEWORK]) {
      expect(f.say, f.id).toContain(f.lit);
      expect(f.lit.length, f.id).toBeLessThan(f.say.length);
    }
    for (const [page, n] of [['', 6], ['work/', 8]] as const) expect((built(page).match(/<b class="lit">/g) ?? []).length, page).toBe(n);
  });

  it('every photograph has a light for its room, and its page uses it', () => {
    for (const file of files) {
      const { light, shadow } = roomLight(file);
      expect(light, file).toMatch(/^#[0-9a-f]{6}$/i);
      expect(shadow, file).toMatch(/^#[0-9a-f]{6}$/i);
      expect(built(`photography/${file}/`), file).toContain(tint(light, 0.2));
    }
  });

  it('each wall carries itself in miniature, one stroke per print', () => {
    const strokes = (html: string) => html.split('data-wall-map').slice(1).map((m) => (m.slice(0, m.indexOf('</div>')).match(/<i /g) ?? []).length);
    expect(strokes(built(''))).toEqual([ONE_LIGHT.length]);
    expect(strokes(built('photography/archive/'))).toEqual([TWO_LIGHTS.length, ONE_LIGHT.length]);
  });

  it('photographs hang without a ring or a rounded corner', () => {
    const tile = readFileSync('src/pages/photography/archive.astro', 'utf8').match(/class=\{`gallery-item[^`]*`\}/)?.[0] ?? '';
    expect(tile).not.toMatch(/rounded|ring-1/);
  });

  it('the carry stands down for reduced motion and cleans up after itself', () => {
    const src = readFileSync('src/scripts/photo-carry.ts', 'utf8');
    expect(src).toContain('prefersReducedMotion()');
    expect(src).toContain("removeAttribute('data-carried')");
    expect(readFileSync('src/styles/transitions.css', 'utf8')).toContain('[data-carried] { view-transition-name: carried; }');
  });
});
