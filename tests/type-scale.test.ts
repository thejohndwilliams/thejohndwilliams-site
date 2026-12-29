import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// John, 2026-12-29: "font types and sizes need to be uniform across the site."
// Every size comes from the one set in global.css. A page may not carry its own.

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.(css|astro)$/.test(e.name) ? [p] : [];
  });
}
const SOURCES = files('src').filter((p) => !/print|lab/.test(p));

describe('one set of type sizes', () => {
  it('names five steps and no more', () => {
    const css = readFileSync('src/styles/global.css', 'utf8');
    const steps = [...new Set([...css.matchAll(/^\s*(--fs-[a-z]+):/gm)].map((m) => m[1]))];
    expect(steps).toEqual(['--fs-small', '--fs-name', '--fs-sub', '--fs-head', '--fs-title']);
  });

  it('lets no rule grow type on its own', () => {
    // The root, the phone header's six words and the phone's photograph rail
    // are fitted to the width of the window; nothing else is.
    const FITTED = ['clamp(1rem, 0.943rem + 0.28vw, 1.125rem)', 'min(0.8vw, 1.9rem)', 'clamp(0.95rem, 4.2vw, 1.12rem)', 'clamp(0.8125rem, 3.7vw, 0.9375rem)'];
    const own = SOURCES.flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/font(?:-size)?:\s*([^;}]*\d(?:vw|vh|vmin)[^;}]*)/g)]
      .filter((m) => !FITTED.includes(m[1].trim())).map((m) => `${p}: ${m[1]}`));
    expect(own).toEqual([]);
  });

  it('writes no large size by hand', () => {
    const own = SOURCES.flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/font-size:\s*([\d.]+)rem/g)]
      .filter((m) => Number(m[1]) > 1).map((m) => `${p}: ${m[1]}rem`));
    expect(own).toEqual([]);
  });

  it('gives a study the same title as any other page', () => {
    expect(readFileSync('src/styles/study-cover.css', 'utf8')).toMatch(/\.cover__mast \{[^}]*font-size: var\(--fs-title\)/);
  });
});
