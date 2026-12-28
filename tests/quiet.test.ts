// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// "Less, and better" in docs/DESIGN.md (John, 2026-12-27).
const ROOT = process.cwd();
const page = (p: string) => readFileSync(join(ROOT, 'dist', p, 'index.html'), 'utf8');
const ROOMS = ['', 'photography', 'photography/img-6552', 'work', 'work/verification-gate', 'beyond', 'beyond/depth', 'measured-light', 'about', 'links'];
const styles = readdirSync(join(ROOT, 'src/styles'))
  .filter((f) => f.endsWith('.css') && !/print|glass-lab|about-lab/.test(f))
  .map((f) => [f, readFileSync(join(ROOT, 'src/styles', f), 'utf8')] as const);

describe('quiet luxury: less, and better', () => {
  it('no room carries more than one piece of glass', () => {
    for (const r of ROOMS) expect((page(r).match(/data-gpill/g) || []).length, r || 'home').toBeLessThanOrEqual(1);
  });

  it('the header spells the name out, and Contact is a word', () => {
    const header = page('work').match(/<header[\s\S]*?<\/header>/)?.[0] ?? '';
    expect(header).toContain('John D. Williams');
    expect(header).not.toMatch(/btn-|gpill|<svg[^>]*arrow/);
  });

  it('the retired tan and grey stay retired', () => {
    for (const [file, css] of styles) expect(css, file).not.toMatch(/#(868686|C6B498|C7C0AF|8c8c8c)\b/i);
  });

  it('studies set nothing in bold', () => {
    for (const [file, css] of styles) {
      if (/^global/.test(file)) continue;
      expect(css, file).not.toMatch(/font-weight:\s*(500|600|700|bold)/);
    }
  });

  it('Home shows six names and one figure at a time', () => {
    const home = page('');
    expect((home.match(/class="names__item/g) || []).length).toBe(6);
    expect(home).toContain('data-keep');
  });
});
