// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'src');

describe('phase 2 motion runtime', () => {
  const motion = readFileSync(join(SRC, 'lib/motion.ts'), 'utf8');
  const layout = readFileSync(join(SRC, 'layouts/BaseLayout.astro'), 'utf8');
  const css = readFileSync(join(SRC, 'styles/global.css'), 'utf8');
  const home = readFileSync(join(SRC, 'pages/index.astro'), 'utf8');
  const beyond = readFileSync(join(SRC, 'pages/beyond.astro'), 'utf8');
  const measured = readFileSync(join(SRC, 'pages/measured-light.astro'), 'utf8');

  it('binds ClientRouter lifecycle and tears observers down before swap', () => {
    expect(layout).toContain('bindMotionRuntime');
    expect(motion).toContain("astro:page-load");
    expect(motion).toContain("astro:after-swap");
    expect(motion).toContain("astro:before-swap");
    expect(motion).toMatch(/revealObserver\?\.disconnect\(\)/);
    expect(motion).toMatch(/exifObserver\?\.disconnect\(\)/);
    expect(motion).toMatch(/bottomNavAbort\?\.abort\(\)/);
    expect(motion).toMatch(/specularAbort\?\.abort\(\)/);
    expect(motion).toMatch(/discloseAbort\?\.abort\(\)/);
    expect(motion).toContain('bindDisclose');
  });

  it('keeps a static reduced-motion path and Lenis-aware back-to-top', () => {
    expect(motion).toContain("prefers-reduced-motion: reduce");
    expect(motion).toContain('lenis.scrollTo(0)');
    expect(css).toContain('--ease-reveal');
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.exif-row/);
  });

  it('keeps the hour, chosen before the first picture is asked for', () => {
    const stage = readFileSync(join(SRC, 'components/home/Stage.astro'), 'utf8');
    expect(home).toContain('<Stage />');
    expect(stage).toContain('data-hours=');
    expect(stage.indexOf('id="hour-img"')).toBeLessThan(stage.indexOf('src="/js/hour.js"'));
    expect(stage).toMatch(/id="hour-img"[^>]*loading="lazy"/);
  });

  it('places dither on beyond, measured-light, and dark seams, never as a photo wash', () => {
    expect(beyond).toContain('page-beyond');
    expect(measured).toContain('page-measured-light');
    expect(css).toContain('--dither-tile');
    expect(css).toContain('.page-beyond .beyond-section::before');
    expect(css).toContain('.page-measured-light .ml-block::before');
    expect(css).toContain('.section-seam::before');
    expect(css).toMatch(/prefers-reduced-transparency: reduce/);
    expect(css).toMatch(/update: slow/);
    const live = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(live).not.toContain('mask-image: url(');
    expect(live).not.toContain('backdrop-filter: url(');
  });

  it('keeps vite css minify on esbuild so backdrop-filter survives', () => {
    const astro = readFileSync(join(ROOT, 'astro.config.mjs'), 'utf8');
    expect(astro).toContain("cssMinify: 'esbuild'");
  });
});
