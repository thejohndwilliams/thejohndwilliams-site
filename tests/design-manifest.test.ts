// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const MANIFEST = JSON.parse(readFileSync(join(ROOT, 'docs/design-manifest.json'), 'utf8'));
const DIST = join(ROOT, 'dist');

function walk(dir: string, ext: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, ext, acc);
    else if (p.endsWith(ext)) acc.push(p);
  }
  return acc;
}

describe('design manifest', () => {
  it('records OLED default, zero toggles, and a single Contact CTA', () => {
    expect(MANIFEST.canvas.default).toBe('#000000');
    expect(MANIFEST.chrome.zeroDisplayThemeModeToggles).toBe(true);
    expect(MANIFEST.chrome.contactCta.label).toBe('Contact');
    expect(MANIFEST.chrome.contactCta.count).toBe(1);
    expect(MANIFEST.chrome.contactCta.resumePill).toBe(false);
    expect(MANIFEST.copy.emDash).toBe(false);
    expect(MANIFEST.copy.bannedPhrases).toEqual([
      'satellite communications',
      'incident command',
      'enterprise operations',
    ]);
  });

  it('is wired from CLAUDE.md and DESIGN.md', () => {
    const claude = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8');
    const design = readFileSync(join(ROOT, 'docs/DESIGN.md'), 'utf8');
    expect(claude).toContain('docs/DESIGN.md');
    expect(claude).toContain('docs/design-manifest.json');
    expect(design).toContain('design-manifest.json');
  });

  it('built pages honor chrome, copy, and hero locks', () => {
    if (!existsSync(join(DIST, 'index.html'))) return;
    const pages = walk(DIST, '.html');
    expect(pages.length).toBeGreaterThan(10);
    for (const file of pages) {
      const html = readFileSync(file, 'utf8');
      const rel = file.slice(DIST.length);
      if (/glass-lab|about-lab/.test(rel)) continue;
      expect(html, rel).not.toContain('\u2014');
      const lower = html.toLowerCase();
      for (const phrase of MANIFEST.copy.bannedPhrases) {
        expect(lower, `${rel} ${phrase}`).not.toContain(phrase);
      }
      expect(html, rel).not.toContain('theme-toggle');
      expect(html, rel).not.toContain('data-theme-toggle');
    }
    const home = readFileSync(join(DIST, 'index.html'), 'utf8');
    expect(home).toContain('content="#000000"');
    const header = home.match(/<header[\s\S]*?<\/header>/)?.[0] ?? '';
    const contact = header.match(/>\s*Contact\s*</g) || [];
    expect(contact.length).toBeGreaterThanOrEqual(1);
    expect(header).not.toMatch(/Resume|Résumé/);
    const photo = readFileSync(join(DIST, 'photography/index.html'), 'utf8');
    expect(photo).not.toMatch(/hero[^>]*opacity-/);
    const measured = readFileSync(join(DIST, 'measured-light/index.html'), 'utf8');
    const hero = measured.match(/<img\b[^>]*ml-hero__img[^>]*>/)?.[0] ?? '';
    expect(hero).toMatch(/width="\d+"/);
    expect(hero).toMatch(/height="\d+"/);
    expect(hero).not.toMatch(/opacity-/);
    const evals = readFileSync(join(DIST, 'work/public-ledger/evals/index.html'), 'utf8');
    expect(evals).toContain('Effort Curve (k = 1 / 2 / 3)');
    expect(evals).toContain('Illustrative seed figures');
    expect(evals).not.toContain('\u2014');
  });
});
