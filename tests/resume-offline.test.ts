// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');
const NEEDLES = [
  'John-D-Williams-Resume.pdf',
  'Williams-John-D-Resume.pdf',
  'Résumé (PDF)',
  'Resume (PDF)',
];

function walk(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

describe('resume PDF stays off the public site until John approves the text', () => {
  it('ships no resume PDF in public/ or dist/', () => {
    expect(existsSync(join(ROOT, 'public', 'files', 'John-D-Williams-Resume.pdf'))).toBe(false);
    expect(existsSync(join(DIST, 'files', 'John-D-Williams-Resume.pdf'))).toBe(false);
    expect(existsSync(join(ROOT, 'public', 'files', 'Williams-John-D-Resume.pdf'))).toBe(false);
  });

  it('ships no resume link or Resume pill in built HTML', () => {
    const html = walk(DIST).filter((file) => file.endsWith('.html'));
    expect(html.length).toBeGreaterThan(10);
    for (const file of html) {
      const body = readFileSync(file, 'utf8');
      for (const needle of NEEDLES) {
        expect(body, `${file} ${needle}`).not.toContain(needle);
      }
    }
    const work = readFileSync(join(DIST, 'work', 'index.html'), 'utf8');
    expect(work).not.toContain('/files/John-D-Williams-Resume.pdf');
    expect(work).not.toMatch(/Resume|Résumé/);
  });

  it('301s the old resume URLs to /work/ with no chain, and keeps sitemap and robots clear', () => {
    const redirects = readFileSync(join(ROOT, 'public', '_redirects'), 'utf8');
    expect(redirects).toMatch(/^\/files\/John-D-Williams-Resume\.pdf\s+\/work\/\s+301$/m);
    expect(redirects).toMatch(/^\/files\/Williams-John-D-Resume\.pdf\s+\/work\/\s+301$/m);
    expect(redirects).toMatch(/^\/resume\s+\/work\/\s+301$/m);
    expect(redirects).toMatch(/^\/resume\/\s+\/work\/\s+301$/m);
    expect(redirects).not.toMatch(/John-D-Williams-Resume\.pdf\s+301/);
    const sitemap = readFileSync(join(DIST, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).not.toMatch(/resume/i);
    const robots = readFileSync(join(DIST, 'robots.txt'), 'utf8');
    expect(robots).not.toMatch(/resume/i);
  });
});
