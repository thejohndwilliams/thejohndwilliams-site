// @vitest-environment node
// /beyond rebuild locks (2026-10-28, owner order: one grammar for the page).
// The seven static relief thumbnails became one scrubbed figure that shares
// the layer figure's caption, slider and Replay grammar; the page runs as
// three acts under one header grammar; the hero is the Work hero verbatim.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('relief depth scrub (the seven depths as one figure)', () => {
  const figure = read('src/components/DepthScrub.astro');
  const script = read('src/scripts/depth-scrub.ts');
  const relief = read('src/components/ReliefStudies.astro');
  const css = read('src/styles/beyond.css');

  it('replaces the thumbnail grid and is wired into the page bootstrap', () => {
    expect(relief).toContain('<DepthScrub />');
    expect(relief).not.toContain('depth-grid');
    expect(relief).not.toContain('depth__label');
    // On load and after every view-transition swap, like the depth study.
    const study = read('src/scripts/beyond-study.ts');
    expect(study).toMatch(/function start\(\)[\s\S]*initDepthStudy\(\);\s*initDepthScrub\(\);/);
    expect(study).toMatch(/start\(\);\s*document\.addEventListener\('astro:after-swap', start\)/);
    for (const page of ['depth', 'surface', 'texture']) expect(read(`src/pages/beyond/${page}.astro`), page).toContain("import '../../scripts/beyond-study'");
  });

  it('exposes one seven-stop keyboard range that announces millimetres', () => {
    expect(figure).toContain("export const DEPTHS_MM = [1, 2, 3, 4, 6, 9, 14] as const");
    expect(figure).toContain('<span class="sr-only">Relief depth</span>');
    expect(figure).toContain('type="range"');
    expect(figure).toContain('min="0"');
    expect(figure).toContain('max={String(DEPTHS_MM.length - 1)}');
    expect(figure).toContain('step="1"');
    expect(figure).toContain('aria-valuetext={`${DEPTHS_MM[REST]} mm`}');
    expect(figure).toContain('<output class="bfig__readout" aria-live="polite" data-scrub-output>');
    expect(figure).toContain('const REST = 3;');
    expect(script).toContain("range!.setAttribute('aria-valuetext', label)");
    expect(script).toContain('output!.textContent = label');
  });

  it('crossfades two stacked frames and never fetches all seven before it is near the viewport', () => {
    expect(figure.match(/class="depth-scrub__frame/g)).toHaveLength(2);
    expect(figure).toContain('loading="lazy"');
    expect(figure).not.toContain('fetchpriority');
    expect(script).toContain('prefetchAll()');
    expect(script).toContain('activeImg?.currentSrc');
    expect(script).toContain("i.decoding = 'async'");
    expect(script).toContain('IntersectionObserver');
    expect(script).toContain("PREFETCH_MARGIN = '600px 0px'");
    expect(css).toContain('.depth-scrub__frame.is-active');
    expect(css).toMatch(/\.depth-scrub__frame \{[^}]*transition: opacity 120ms/);
  });

  it('plays once, rests at 4 mm, holds still under reduced motion, and tears down on navigation', () => {
    expect(script).toContain("window.matchMedia('(prefers-reduced-motion: reduce)').matches");
    expect(script).toMatch(/if \(reduced\) \{\s*show\(rest\);\s*return;/);
    expect(script).toContain('scrubObserver?.disconnect()');
    expect(script).toContain('scrubAbort?.abort()');
    expect(script).toContain("document.addEventListener('astro:before-swap', onBeforeSwap, { once: true, signal })");
    // The depth study fires a synthetic astro:after-swap when a plate mounts;
    // a re-init must not replay the figure or snap it back to 4 mm.
    expect(script).toContain('let playedOnce = false');
    expect(script).toContain('if (played) return;');
    expect(script).toMatch(/frames\.findIndex\(\(f\) => f\.classList\.contains\('is-active'\)\)/);
  });

  it('frames carry their width in the filename: /images/* is immutable for a year', () => {
    // 2026-10-28 incident: the 1240px renders replaced the 620px files in
    // place under the same names. _headers serves /images/* immutable with a
    // one-year max-age, so every earlier visitor kept the old 620px frames.
    // A changed image gets a new name, never an in-place overwrite.
    const headers = read('public/_headers');
    expect(headers).toMatch(/\/images\/\*\s+Cache-Control: public, max-age=31536000, immutable/);
    expect(figure).toContain('/images/relief/depth-${mm}mm-w1240.${ext}');
    expect(script).toContain('/images/relief/depth-${mm}mm-w1240.${ext}');
    for (const mm of [1, 2, 3, 4, 6, 9, 14]) {
      for (const ext of ['avif', 'webp']) {
        expect(() => read(`public/images/relief/depth-${mm}mm-w1240.${ext}`)).not.toThrow();
        expect(() => read(`public/images/relief/depth-${mm}mm.${ext}`)).toThrow();
      }
    }
  });

  it('keeps public copy free of em dashes and inline styles, with no sales wording', () => {
    const banned = ['purchase', 'sale', 'price', 'edition', 'inquire', 'licence', 'license'];
    for (const body of [figure, script, relief]) {
      expect(body).not.toContain('—');
      expect(body).not.toMatch(/\sstyle="/);
      expect(body).not.toContain('style.cssText');
    }
    const lower = figure.toLowerCase();
    for (const word of banned) {
      expect(lower, word).not.toMatch(new RegExp(`\\b${word}\\b`));
    }
    expect(figure).toContain('Seven depths, one photograph.');
  });
});

describe('the studies under /beyond: figure and header grammar', () => {
  const depth = read('src/pages/beyond/depth.astro');
  const relief = read('src/components/ReliefStudies.astro');
  const css = read('src/styles/beyond.css');
  const study = read('src/styles/depth-study.css');

  it('every study opens with the way back, its name, and one paragraph', () => {
    const head = read('src/components/StudyHead.astro');
    expect(head).toMatch(/<p class="eyebrow"><a href="\/beyond\/">Beyond<\/a><\/p>\s*<h1 class="t-sub font-serif">/);
    for (const page of ['depth', 'surface', 'texture']) expect(read(`src/pages/beyond/${page}.astro`), page).toContain('<StudyHead title=');
    expect(css).toMatch(/\.beyond-text h1 \{[^}]*margin: 0\.5rem 0 1\.5rem/);
  });

  it('/beyond itself loads none of it, and hides nothing behind a hover on touch', () => {
    const index = read('src/pages/beyond.astro');
    for (const part of ['DepthStack', 'KineticPlate', 'LiquidPlate', 'ReliefStudies', 'beyond.css']) expect(index, part).not.toContain(part);
    const list = read('src/styles/beyond-index.css');
    const at = list.indexOf('and (hover: hover)');
    expect(at).toBeGreaterThan(0);
    expect(list.slice(0, at)).not.toMatch(/opacity:\s*0/);
  });

  it('one control material on the page: words, no boxes, no glass chip rail (2026-12-27)', () => {
    expect(depth).not.toContain('glass-chip-rail');
    expect(depth).toContain('class="depth-mode__btn bfig__action" data-depth-mode="planes"');
    expect(depth).toContain('class="depth-mode__btn bfig__action" data-depth-mode="points"');
    expect(css).toMatch(/\.bfig__action, \.depth-stack__replay \{[^}]*min-height: 44px[^}]*border: 0;/);
    expect(study).not.toContain('glass-chip-rail');
  });

  it('figures share one block: tag, caption, controls, notes', () => {
    for (const body of [relief, read('src/components/DepthScrub.astro')]) {
      expect(body).toContain('<figcaption class="bfig__side">');
      expect(body).toContain('<p class="bfig__tag">');
      expect(body).toContain('<p class="bfig__cap">');
    }
    expect(depth).toContain('<p class="bfig__tag">{row.title}</p>');
    expect(depth).toContain('<p class="bfig__cap">{row.note}</p>');
    expect(css).toMatch(/\.bfig__cap \{[^}]*font-family: 'EB Garamond'/);
    expect(css).toMatch(/\.bfig__controls \{[^}]*margin-top: 1\.25rem/);
    expect(css).toMatch(/\.bfig__notes \{[^}]*margin-top: 1\.5rem/);
    // The rail keeps its literal relative scale and never takes the split.
    expect(relief).toContain('class="bfig bfig--rail"');
    expect(relief).not.toContain('bfig--portrait"><div class="bfig__media"><div class="edition-rail"');
  });
});
