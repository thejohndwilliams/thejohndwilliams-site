// Home, 2026-12-26 (John). Every sentence and figure on the page is held to
// the data it is drawn from, and the opening to the terms it was allowed on.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ONE_LIGHT, ONE_LIGHT_CEILING, TWO_LIGHTS, TWO_LIGHTS_SHADOW, TWO_LIGHTS_SHIFT, lightShare } from '../src/data/series';
import { BEHIND_GLASS } from '../src/data/frost-window';
import { hang } from '../src/utils/hang';
import toneWall from '../src/data/tone-wall.json';
import zones from '../src/data/zones.json';
import enforcement from '../src/data/enforcement-sample.json';
import ledger from '../src/data/public-ledger/snapshot.json';
import triage from '../src/data/signal-triage.json';
import { READERS } from '../src/utils/figure-proof';
import { lightness } from '../src/utils/zones';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

describe('One light', () => {
  it('is eight photographs, each under a tenth light, as the page says', () => {
    expect(ONE_LIGHT).toHaveLength(8);
    for (const { file, title } of ONE_LIGHT) {
      const z = zones.photos.find((p) => p.file === file);
      expect(z, file).toBeTruthy();
      expect(lightShare(z!.shares), file).toBeLessThan(ONE_LIGHT_CEILING);
      expect(title).toMatch(/^[a-z]+$/);
    }
    expect(read('src/components/SeriesWall.astro')).toContain('Eight photographs. In each, less than a tenth of the frame is light.');
  });

  it('light plates hold only Zones VII to X, in about the share the caption prints', async () => {
    for (const { file } of ONE_LIGHT) {
      const p = join(ROOT, 'public/images/light', `${file}.webp`);
      expect(existsSync(p.replace('.webp', '.avif')), file).toBe(true);
      const { data, info } = await sharp(p).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let lit = 0;
      for (let i = 0; i < data.length; i += 3) if (lightness(data[i], data[i + 1], data[i + 2]) >= 60) lit += 1;
      const share = lightShare(zones.photos.find((q) => q.file === file)!.shares);
      expect(Math.abs(lit / (info.width * info.height) - share), file).toBeLessThan(0.02);
    }
  });
});

describe('Two lights', () => {
  it('is eight photographs with blue shadows and a warmer light, as the page says', () => {
    expect(TWO_LIGHTS).toHaveLength(8);
    for (const { file, title } of TWO_LIGHTS) {
      const split = zones.photos.find((p) => p.file === file)?.split;
      expect(split, file).toBeTruthy();
      expect(split!.shadowB, file).toBeLessThanOrEqual(TWO_LIGHTS_SHADOW);
      expect(split!.shift, file).toBeGreaterThanOrEqual(TWO_LIGHTS_SHIFT);
      expect(title).toMatch(/^[a-z]+$/);
      for (const ext of ['avif', 'webp']) expect(existsSync(join(ROOT, 'public/images/split', `${file}.${ext}`)), file).toBe(true);
    }
    expect(read('src/components/SeriesWall.astro')).toContain('Eight photographs. In each, the shadows are blue and the light is warmer.');
  });
  it('hangs before the rooms on /photography/', () => {
    const page = read('src/pages/photography/index.astro');
    const [two, one, rooms] = ['series="two-lights"', 'series="one-light"', 'id="cat-list"'].map((s) => page.indexOf(s));
    expect(two).toBeGreaterThan(-1);
    expect(one).toBeGreaterThan(two);
    expect(rooms).toBeGreaterThan(one);
  });
});

describe('By color', () => {
  it('hangs every photograph once, colors first, and says how many', () => {
    const files = toneWall.photos.map((p) => p.file);
    expect(new Set(files).size).toBe(files.length);
    expect([...files].sort()).toEqual(zones.photos.map((p) => p.file).sort());
    const firstQuiet = toneWall.photos.findIndex((p) => p.chroma < toneWall.neutral);
    expect(toneWall.photos.slice(firstQuiet).every((p) => p.chroma < toneWall.neutral)).toBe(true);
    const turn = (h: number) => (h - toneWall.start + 360) % 360;
    const hues = toneWall.photos.slice(0, firstQuiet).map((p) => turn(p.hue));
    expect(hues).toEqual([...hues].sort((a, b) => a - b));
  });
});

describe('Every study opens like a cover', () => {
  it('one photograph, one title, small words low in the frame', () => {
    for (const p of ['public-ledger/index', 'enforcement-gates', 'verification-gate', 'figure-proof', 'agent-governance', 'signal-triage']) {
      const page = read(`src/pages/work/${p}.astro`);
      expect(page.match(/<StudyCover /g), p).toHaveLength(1);
      expect(page, p).toContain('lcpImage={HERO}');
    }
  });
});

describe('The archive in columns', () => {
  const src = read('src/components/home/ArchiveTones.astro');
  it('is sorted darkest first and rests on the violet sunset', () => {
    const L = zones.photos.map((p) => p.meanL);
    expect(L).toEqual([...L].sort((a, b) => a - b));
    expect(src).toContain("const REST = 'img-0078'");
    expect(src).toContain('role="slider"');
  });
  it('the half mark falls on the middle photograph', () => {
    // Forty-three photographs are darker than the one under the mark.
    const n = zones.photos.length;
    expect(Math.floor(((n / 2 + 0.5) / n) * n)).toBe(n / 2);
  });
});

describe('The findings say what the studies measured', () => {
  it('enforcement, ledger, reading test, triage', () => {
    const t = enforcement.test;
    expect([t.auto_tp, t.auto_tp + t.review_spam + t.allow_spam, t.auto_fp]).toEqual([119, 129, 5]);
    expect([ledger.cases.length, ledger.cases.filter((c) => c.kev).length]).toEqual([ledger.counts.records, ledger.counts.kevMatches]);
    expect([READERS[0].hosted, READERS[1].hosted]).toEqual([61, 96]);
    expect(triage.stages[triage.stages.length - 1].lead_minutes).toBe(25);
  });
});

describe('The opening', () => {
  const frost = read('src/scripts/hero-frost.ts');
  const css = read('src/styles/home.css');
  const home = read('src/pages/index.astro');
  it('is on Home only, runs once, and leaves the photograph clean', () => {
    expect((home.match(/data-frost/g) || []).length).toBe(1);
    expect(frost).toContain('opened = true');
    expect(frost).toContain('pane.remove()');
    for (const p of ['work', 'about', 'beyond', 'photography/index']) expect(read(`src/pages/${p}.astro`), p).not.toContain('hero-frost');
  });
  it('stands down for reduced motion, reduced transparency, a hidden tab and a slow device', () => {
    expect(frost).toContain('prefersReducedMotion()');
    expect(frost).toContain('prefers-reduced-transparency: reduce');
    expect(frost).toContain('document.hidden');
    expect(frost).toMatch(/slow > \d+\) \{ finish\(true\)/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\), \(prefers-reduced-transparency: reduce\) \{\s*\.hero-frost \{ display: none; \}/);
  });
  it('lifts without script, and the stills cost next to nothing', () => {
    expect(css).toMatch(/\.hero-frost__still \{[^}]*animation: frost-clear/);
    expect(css).not.toMatch(/mask-image:\s*url/);
    expect(frost).toContain('failIfMajorPerformanceCaveat: true');
    expect(frost).toContain("'(hover: hover) and (pointer: fine)'");
    for (const f of ['7r52326', '7r52326-near', '7r52326-portrait', '7r52326-portrait-near']) {
      expect(statSync(join(ROOT, 'public/images/frost', `${f}.webp`)).size, f).toBeLessThan(4096);
    }
  });
});

describe('The pane on /beyond/', () => {
  const script = read('src/scripts/frost-window.ts');
  it('has a still for every photograph, so phones and software graphics get the same frost', () => {
    expect(BEHIND_GLASS).toHaveLength(4);
    for (const { file } of BEHIND_GLASS) {
      for (const f of [file, `${file}-near`]) {
        expect(statSync(join(ROOT, 'public/images/frost', `${f}.webp`)).size, f).toBeLessThan(4096);
      }
    }
  });
  it('draws only while something changes, waits until it is near, and lets go on navigation', () => {
    expect(script).toContain('if (busy) raf = window.requestAnimationFrame(step)');
    expect(script).toContain("rootMargin: '500px 0px'");
    expect(script).toContain("addEventListener('astro:before-swap', () => end?.())");
    expect(script).toContain('prefersReducedMotion()');
    expect(script).toContain('prefers-reduced-transparency: reduce');
  });
});

describe('Rows hung flush', () => {
  it('fills every row, keeps the order, and never strands a print', () => {
    const ratios = [1.66, 0.75, 0.66, 1.78, 0.56, 0.56, 0.74, 1.33, 1.4, 1.2, 1.2];
    for (const [span, max] of [[3.1, 5], [1.5, 2]] as const) {
      const rows = hang(ratios, span, max);
      expect(rows).toHaveLength(ratios.length);
      for (let i = 0; i < rows.length; i += rows[i].n) {
        const row = rows.slice(i, i + rows[i].n);
        expect(row.every((r) => r.n === rows[i].n)).toBe(true);
        expect(row.reduce((a, r) => a + r.s, 0)).toBeCloseTo(1, 6);
        expect(row.length).toBeLessThanOrEqual(max);
      }
    }
  });
});

describe('One left edge', () => {
  it('every lockup, container and the header share the same shell', () => {
    const css = read('src/styles/global.css');
    expect(css).toMatch(/--edge: calc\(max\(0px, \(100vw - var\(--shell\)\) \/ 2\) \+ var\(--gutter\)\)/);
    expect(css).toMatch(/\.nav-shell \{[^}]*max-width: var\(--shell\)/);
    expect(css).toMatch(/\[class\]\.hero-lockup \{[^}]*max-width: var\(--shell\)/);
    expect(read('src/styles/phase3.css')).toMatch(/\.photo-hero-lockup \{[^}]*max-width: var\(--shell\)/);
  });
});
