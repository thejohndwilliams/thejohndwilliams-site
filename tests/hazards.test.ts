// Hazard locks — rules that previously lived only in prose (skill docs,
// memory files, CLAUDE.md) and were re-violated anyway. Each lock names
// the incident that created it. If one of these fails, the fix is almost
// never "loosen the test": read the comment, then fix the source.
// Added 2026-06-11 (foundation session).
// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');

function walk(dir: string, exts: string[], acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, exts, acc);
    else if (exts.some((e) => p.endsWith(e))) acc.push(p);
  }
  return acc;
}

// Strip CSS//JSX block comments and HTML comments so retired terms can be
// mentioned in comments (e.g. the global.css iOS-trap note) without tripping.
const strip = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

const srcFiles = walk(SRC, ['.astro', '.css', '.ts', '.mjs']);
const src = srcFiles.map((p) => ({ p: p.slice(ROOT.length), body: strip(readFileSync(p, 'utf8')) }));

describe('hazard locks: source', () => {
  it('font-light never appears — no 300 weight is loaded; browsers synthesize fake-thin (Mobile Optimization, 2026-06)', () => {
    const hits = src.filter(({ body }) => /\bfont-light\b/.test(body)).map(({ p }) => p);
    expect(hits).toEqual([]);
  });

  it('mask-image:url() / backdrop-filter:url() never ship — iOS Safari passes @supports then paints transparent', () => {
    const hits = src
      .filter(({ body }) => /(mask-image\s*:\s*url\(|backdrop-filter\s*:\s*url\()/.test(body))
      .map(({ p }) => p);
    expect(hits).toEqual([]);
  });

  it('gold never returns — #B8973F retired 2026-05-31 ("graded light, no metallic ornament")', () => {
    const hits = src.filter(({ body }) => /#b8973f/i.test(body)).map(({ p }) => p);
    expect(hits).toEqual([]);
  });

  it('retired type never returns — Fraunces, Libre Baskerville, Source Sans', () => {
    const hits = src
      .filter(({ body }) => /fraunces|libre\s?baskerville|source\s?sans/i.test(body))
      .map(({ p }) => p);
    expect(hits).toEqual([]);
  });

  it('button glass carries no off-palette chroma — glass is colorless (honest-glass decision, 2026-07-04)', () => {
    // The material wore hardcoded cyan/pink specular lobes and a
    // blue-violet-magenta wake ring: hues from nowhere in the tokens or the
    // photographs, reading as a painted costume ("what glass is supposed to
    // look like") instead of a material response to the scene. Glass borrows;
    // it does not own color. Allowed hues on controls: white/cream neutrals
    // only. Navy-hour #7E9CB8 joined gold in retirement on 2026-07-28
    // (John: "Nix it for continuity"): hierarchy is brightness in the cream
    // family, never hue. Any painted accent chroma below fails the gate.
    const css = readFileSync(join(SRC, 'styles', 'global.css'), 'utf8');
    const banned = [
      '126,156,184', '126, 156, 184', '#7E9CB8', '#7e9cb8',
      '170,200,225', '170, 200, 225',
      '64,180,255', '64, 180, 255',
      '255,116,198', '255, 116, 198',
      '198,150,255', '198, 150, 255',
      '255,120,196', '255, 120, 196',
      '96,184,255', '96, 184, 255',
      '138,206,255', '138, 206, 255',
    ];
    const hits = banned.filter((b) => css.includes(b));
    expect(hits).toEqual([]);
  });

  it('the retired blue stays retired in EVERY stylesheet, not only global.css (2026-11-24)', () => {
    // The lock above read global.css only, so navy-hour came back through
    // five per-page stylesheets (case-study figures, the record) between
    // 2026-11-17 and 2026-11-24 and CI never saw it. A visual judge run
    // caught it in computed styles. Marks are lit ivory now.
    const dir = join(SRC, 'styles');
    const retired = [/#7e9cb8/i, /126,\s*156,\s*184/, /#b8973f/i, /184,\s*151,\s*63/];
    const offenders: string[] = [];
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.css'))) {
      const body = readFileSync(join(dir, f), 'utf8');
      for (const r of retired) if (r.test(body)) offenders.push(`${f} ${r}`);
    }
    expect(offenders).toEqual([]);
  });

  it('the retired blue and gold stay out of build scripts too (2026-11-25)', () => {
    // The stylesheet lock never read scripts/, so build-og-images.mjs kept
    // painting the rule and eyebrow of every shared link preview navy-hour
    // for four months after the retirement. Generated images are surfaces.
    const dir = join(SRC, '..', 'scripts');
    const retired = [/#7e9cb8/i, /126,\s*156,\s*184/, /#b8973f/i, /184,\s*151,\s*63/];
    const offenders: string[] = [];
    for (const f of readdirSync(dir).filter((n) => /\.(mjs|js|ts|py)$/.test(n))) {
      const body = readFileSync(join(dir, f), 'utf8');
      for (const r of retired) if (r.test(body)) offenders.push(`${f} ${r}`);
    }
    expect(offenders).toEqual([]);
  });

  it('color-utility alpha modifiers are scale values or bracketed — bare /92 is a silent no-op (transparent-lightbox incident, 2026-07-02)', () => {
    // bg-[#0a0a0a]/92 generated NOTHING (92 is not on Tailwind's default
    // opacity scale) and the lightbox backdrop shipped transparent from
    // 2026-04-16 until 2026-07-02. Bare /NN must be a multiple of 5;
    // anything else must be bracketed (bg-[#0a0a0a]/[0.92]). text-* is
    // exempt: /N there is the font-size/line-height shorthand.
    const offenders: string[] = [];
    const re = /(?:bg|from|via|to|border|ring|divide|fill|stroke)-(?:\[[^\]]+\]|[a-z][a-z0-9-]*)\/(\d{1,3})(?!\d|\])/g;
    for (const { p, body } of src) {
      if (!p.endsWith('.astro')) continue;
      for (const m of body.matchAll(re)) {
        if (Number(m[1]) % 5 !== 0) offenders.push(`${p}: ${m[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('.glass-disc / .glass-plate-lb never hard-position the host — lightbox control utilities must win (2026-07-02, 2026-06-09)', () => {
    // .glass-disc { position: relative } out-cascaded the lightbox buttons'
    // `absolute` (unlayered material rules land after utilities in the
    // bundle), pulling all three controls into the flex row and shoving the
    // photo off-center. Third instance of this theft family: .glass-plate-lb
    // caught 2026-06-09, .glass-control carries .fixed/.absolute shims.
    // Hosts take :where() for zero-specificity defaults; pseudo-elements and
    // children may position freely.
    const css = readFileSync(join(SRC, 'styles', 'global.css'), 'utf8');
    for (const cls of ['glass-disc', 'glass-plate-lb']) {
      const m = css.match(new RegExp('(?:^|\\n)\\.' + cls + '\\s*\\{([^}]*)\\}'));
      expect(m, `.${cls} block not found in global.css`).toBeTruthy();
      expect(/position\s*:/.test((m as RegExpMatchArray)[1]), `.${cls} must not declare position on the host (use :where())`).toBe(false);
    }
  });

  it('headings carry no fixed text-size caps — fluid clamp() only (frozen-heading bug, 2026-05-31)', () => {
    const offenders: string[] = [];
    for (const { p, body } of src) {
      if (!p.endsWith('.astro')) continue;
      if (/<h[1-3][^>]*class="[^"]*\btext-(xl|2xl|3xl|4xl|5xl)\b/.test(body)) offenders.push(p);
    }
    expect(offenders).toEqual([]);
  });
});

describe('hazard locks: p1 review fixes (2026-07-19)', () => {
  // Tri-fleet code review P1s. Each lock pins the FIX pattern in source so a
  // refactor cannot silently reintroduce the defect class.
  const base = readFileSync(join(SRC, 'layouts/BaseLayout.astro'), 'utf8');
  const galleryRuntime = readFileSync(join(SRC, 'scripts/photography-gallery.ts'), 'utf8');
  const lab = readFileSync(join(SRC, 'pages/about-lab.astro'), 'utf8');

  it('initBottomNav tears down via AbortController: per-swap window listeners retained detached page trees (2026-06-09 class)', () => {
    const motion = readFileSync(join(SRC, 'lib/motion.ts'), 'utf8');
    expect(motion).toMatch(/bottomNavAbort\?\.abort\(\)/);
    expect(motion).toMatch(/passive: true, signal/);
    expect(base).toContain("from '../lib/motion'");
  });

  it('after-swap owner restarts Lenis and clears lb-open — history-back with the viewer open left scroll dead site-wide', () => {
    const afterSwap = base.slice(base.indexOf("astro:after-swap', () => {", base.indexOf('import Lenis')));
    expect(afterSwap).toContain("classList.remove('lb-open')");
    expect(afterSwap).toContain('lenis.start?.()');
    expect(galleryRuntime).toContain('__lenis?.start?.()');
  });

  it('glass-lab is gated off the production branch - shader bench must never ship on main', () => {
    const glab = readFileSync(join(SRC, 'pages/glass-lab.astro'), 'utf8');
    expect(glab).toContain("CF_PAGES === '1'");
    expect(glab).toContain("(process.env.CF_PAGES_BRANCH || 'main') === 'main'");
    expect(glab).toMatch(/Astro\.redirect\(['"]\/['"]/);
    expect(glab).toContain('noindex={true}');
  });

  it('about-lab is gated off the production branch — "Private" lab copy served publicly on main', () => {
    expect(lab).toContain("CF_PAGES === '1'");
    expect(lab).toContain("(process.env.CF_PAGES_BRANCH || 'main') === 'main'");
    expect(lab).toContain("Astro.redirect('/', 308)");
  });
});

describe('hazard locks: /relief sweep video (2026-07-25)', () => {
  // The relief sweep is the first <video> on the site and the single
  // heaviest asset it serves (~1.5 MB, versus ~150 KB for a gallery hero).
  // It is only affordable because it is never fetched until it is on screen
  // and never fetched at all under reduced motion. Every lock below pins one
  // half of that bargain; losing any one of them turns a quiet page into a
  // 1.5 MB tax on every visitor, including the ones who asked for stillness.
  // Relief folded into Labs (owner ruling 2026-07-31): the body lives in
  // the ReliefStudies component now; every lock below still applies to it.
  const relief = readFileSync(join(SRC, 'components/ReliefStudies.astro'), 'utf8');

  it('the video ships srcless — src is assigned by the observer, not the parser', () => {
    // preload="none" alone is a hint browsers may ignore; a real src in the
    // markup is a real request. The guarantee is the missing attribute.
    expect(relief).toContain('data-src="/video/relief-sweep.mp4"');
    expect(relief).toMatch(/preload="none"/);
    expect(relief).not.toMatch(/<video[^>]*\ssrc=/);
  });

  it('reduced motion removes the video outright — a paused <video> with a src still downloads', () => {
    const rm = relief.slice(relief.indexOf('prefers-reduced-motion: reduce'));
    expect(rm.slice(0, 200)).toContain('video.remove()');
  });

  it('the sweep observer and its listeners tear down on re-init (2026-06-09 detached-tree class)', () => {
    expect(relief).toMatch(/sweepObserver\?\.disconnect\(\)/);
    expect(relief).toMatch(/sweepAbort\?\.abort\(\)/);
    expect(relief).toContain("document.addEventListener('astro:after-swap', initSweep)");
  });

  it('the sweep still stays below the Beyond hero and the video stays decorative', () => {
    // Beyond's hero is the LCP. This still is after the depth and texture
    // acts, so a high fetch priority here both fails offscreen-images and
    // competes with the preloaded hero. The video is never the accessible content.
    const still = relief.slice(relief.indexOf('sweep__still'), relief.indexOf('sweep__video'));
    expect(still).toContain('loading="lazy"');
    expect(still).toContain('decoding="async"');
    expect(still).not.toContain('fetchpriority');
    expect(relief).toMatch(/<video[^>]{0,400}aria-hidden="true"/);
  });
});

describe('hazard locks: p2 review fixes (2026-07-19)', () => {
  const header = readFileSync(join(SRC, 'components/Header.astro'), 'utf8');
  const gallery = readFileSync(join(SRC, 'scripts/photography-gallery.ts'), 'utf8');
  const galleryAtmos = readFileSync(join(SRC, 'scripts/photography-atmos.ts'), 'utf8');
  const baseL = readFileSync(join(SRC, 'layouts/BaseLayout.astro'), 'utf8');
  const slug = readFileSync(join(SRC, 'pages/photography/[slug].astro'), 'utf8');

  it('glass-shelf scroll listener binds once — per-swap re-binding stacked N listeners on the persisted header', () => {
    expect(header).toMatch(/glassHeaderBound/);
  });

  it('lightbox open/close invalidate the slide token — pending swapIn fired post-close and desynced reopen', () => {
    const open = gallery.slice(gallery.indexOf('function openLightbox'), gallery.indexOf('function closeLightbox'));
    const close = gallery.slice(gallery.indexOf('function closeLightbox'), gallery.indexOf('function closeLightbox') + 600);
    expect(open).toContain('navToken++');
    expect(close).toContain('navToken++');
    expect(gallery).toMatch(/abort'.*navToken\+\+.*clearTimeout\(swapTimer\)/);
  });

  it('page observers disconnect on re-init — undisconnected IntersectionObservers pinned detached page trees', () => {
    const motion = readFileSync(join(SRC, 'lib/motion.ts'), 'utf8');
    expect(galleryAtmos).toMatch(/atmosObserver\?\.disconnect\(\)/);
    expect(motion).toMatch(/revealObserver\?\.disconnect\(\)/);
    expect(motion).toMatch(/exifObserver\?\.disconnect\(\)/);
    expect(motion).toContain("astro:before-swap");
    expect(baseL).toContain('bindMotionRuntime');
    expect(slug).not.toMatch(/exifObserver/);
  });
});

describe('hazard locks: built output', () => {
  // Runs against dist/, so the build must precede vitest (npm run gate does).
  it('no em-dash in any built page (standing copy law)', () => {
    if (!existsSync(DIST)) {
      console.warn('hazards: dist/ missing — run the build first for full coverage');
      return;
    }
    const hits = walk(DIST, ['.html'])
      .filter((p) => readFileSync(p, 'utf8').includes('—'))
      .map((p) => p.slice(ROOT.length));
    expect(hits).toEqual([]);
  });

  it('voice law: no ascent/status phrases in any built page (design/VOICE.md, adopted 2026-07-11)', () => {
    if (!existsSync(DIST)) {
      console.warn('hazards: dist/ missing — run the build first for full coverage');
      return;
    }
    // Lowercase substring bans: unfinished credentials, future claims,
    // self-advocacy, interrupted-life vignettes, GPA. Scoped tightly so an
    // essay can still say "on the way to the airport" mid-sentence; only the
    // clause-terminal promise form is banned.
    const bannedLower = ['(in progress)', 'coming soon', 'on the way.', 'not a hobby', 'life intervened', '3.86'];
    // Owner ruling 2026-07-28: "Rising" is the fourth verb of the page
    // eyebrow sequence (making visible / noticing / building / rising) and
    // is LEGAL as the About hero eyebrow. The 2026-07-11 audit read it as
    // an ascent status label; John: "it should read Rising just above my
    // name. Defeats the spirit otherwise." Ascent NOUNS/labels stay banned
    // via the phrase list above; no exact-match element ban remains.
    const bannedExact: string[] = [];
    const offenders: string[] = [];
    for (const p of walk(DIST, ['.html'])) {
      const body = readFileSync(p, 'utf8');
      const lower = body.toLowerCase();
      for (const phrase of bannedLower) if (lower.includes(phrase)) offenders.push(`${p.slice(ROOT.length)} :: ${phrase}`);
      for (const phrase of bannedExact) if (body.includes(phrase)) offenders.push(`${p.slice(ROOT.length)} :: ${phrase}`);
    }
    expect(offenders).toEqual([]);
  });

  it('style-src self without unsafe-inline forbids page <style>', () => {
    const headers = readFileSync(join(ROOT, 'public', '_headers'), 'utf8');
    const csp = headers.split('\n').find((line) => line.includes('Content-Security-Policy')) || '';
    if (/style-src 'self' 'unsafe-inline'/.test(csp)) return;
    expect(csp).toMatch(/style-src 'self'/);
    const transitions = readFileSync(join(SRC, 'styles', 'transitions.css'), 'utf8');
    expect(transitions).toContain('view-transition-name: page');
    if (!existsSync(DIST)) {
      console.warn('hazards: dist/ missing. Run the build first for full coverage');
      return;
    }
    // transition:name used to emit inline view-transition scopes. style-src
    // 'self' refuses those blocks, so the built pages must carry none.
    for (const rel of ['index.html', join('beyond', 'index.html'), join('work', 'index.html')]) {
      const html = readFileSync(join(DIST, rel), 'utf8');
      const blocks = html.match(/<style[\s\S]*?<\/style>/g) || [];
      expect(blocks, `${rel} <style>`).toEqual([]);
      expect(html, `${rel} transition scope`).not.toContain('data-astro-transition-scope');
    }
  });
});

describe('hazard locks: /beyond is reachable (the experiments wing, 2026-07-31)', () => {
  // /relief shipped 2026-07-25 with exactly one inbound link: a 12px muted
  // line at the bottom of /photography, below the fold and below the Inquire
  // button. It was a top-level URL nobody could arrive at from inside the
  // site. Restraint applied to a navigation element is not restraint, it is
  // a dead end. These locks pin the three entry points that fixed it.
  const home = readFileSync(join(SRC, 'pages/index.astro'), 'utf8');
  const work = readFileSync(join(SRC, 'pages/work.astro'), 'utf8');
  const gallery = readFileSync(join(SRC, 'pages/photography/index.astro'), 'utf8');

  it('the home page hands off to /beyond in its body, not only in the header', () => {
    // 2026-12-26: the room tiles retired; the archive section carries it.
    const archive = readFileSync(join(SRC, 'components/home/ArchiveTones.astro'), 'utf8');
    expect(home).toContain('<ArchiveTones />');
    expect(archive).toMatch(/href="\/beyond\/"/);
  });

  it('every room reaches Beyond from the header, and Beyond reaches the object axis (2026-12-27)', () => {
    // Said once: the closing doors on Work and Photography repeated the header.
    const nav = readFileSync(join(SRC, 'utils/date.ts'), 'utf8');
    expect(nav).toMatch(/href: '\/beyond\/'/);
    expect(readFileSync(join(SRC, 'data/beyond.ts'), 'utf8')).toContain('/beyond/surface/');
  });

  it('/relief bio links survive the fold: real 301s to /beyond ship', () => {
    // The relief page folded onward to /beyond (owner rulings 2026-07-31). The
    // link-in-bio URLs printed on cards and profiles must keep resolving:
    // public/_redirects gives Cloudflare Pages a server-side 301. Targets
    // include the trailing slash so the hop lands on the canonical URL.
    const redirects = readFileSync(join(SRC, '../public/_redirects'), 'utf8');
    expect(redirects).toMatch(/^\/relief\s+\/beyond\/surface\/\s+301$/m);
    expect(redirects).toMatch(/^\/relief\/\s+\/beyond\/surface\/\s+301$/m);
    expect(redirects).toMatch(/^\/labs\s+\/beyond\/\s+301$/m);
    expect(redirects).toMatch(/^\/labs\/\s+\/beyond\/\s+301$/m);
  });

  it('no surface gains a second ivory CTA for relief: relief links are not btn-primary', () => {
    for (const [name, body] of [['index', home], ['work', work], ['photography', gallery]] as const) {
      const hits = Array.from(body.matchAll(/href="\/relief"[^>]*/g)).map((m) => m[0]);
      for (const h of hits) expect(h, `${name}: relief link must not be a btn-primary`).not.toContain('btn-primary');
    }
  });
});

describe('hazard locks: CSP style-src (2026-08-22)', () => {
  // This block also covers script-src.
  const headers = readFileSync(join(ROOT, 'public', '_headers'), 'utf8');
  const csp = headers.split('\n').find((line) => line.includes('Content-Security-Policy')) || '';
  const base = readFileSync(join(SRC, 'layouts/BaseLayout.astro'), 'utf8');

  it('style-src is self only; style-src-attr carries unsafe-inline; script-src has no unsafe-inline', () => {
    expect(csp).toMatch(/style-src 'self'/);
    expect(csp).not.toMatch(/style-src 'self' 'unsafe-inline'/);
    expect(csp).toMatch(/style-src-attr 'unsafe-inline'/);
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it('glass-lens SVG uses classes, not a style attribute', () => {
    expect(base).toContain('id="glass-lens"');
    expect(base).not.toMatch(/<svg[^>]*style=/);
  });

  it('script-src without unsafe-inline forbids inline module and bare script tags on home, work, beyond (2026-08-22 CSP vs built output)', () => {
    const headers = readFileSync(join(ROOT, 'public', '_headers'), 'utf8');
    const csp = headers.split('\n').find((line) => line.includes('Content-Security-Policy')) || '';
    if (/script-src[^;]*unsafe-inline/.test(csp)) return;
    expect(csp).toMatch(/script-src 'self'/);
    if (!existsSync(DIST)) {
      console.warn('hazards: dist/ missing — run the build first for full coverage');
      return;
    }
    for (const rel of ['index.html', join('work', 'index.html'), join('beyond', 'index.html')]) {
      const html = readFileSync(join(DIST, rel), 'utf8');
      expect(html.includes('<script type="module">'), `${rel} inline module`).toBe(false);
      expect(html.includes('<script>'), `${rel} bare script`).toBe(false);
    }
  });
});

describe('hazard locks: immersive opening and smooth scroll (2026-11-14)', () => {
  const css = readFileSync(join(SRC, 'styles/global.css'), 'utf8');
  const layout = readFileSync(join(SRC, 'layouts/BaseLayout.astro'), 'utf8');
  const header = readFileSync(join(SRC, 'components/Header.astro'), 'utf8');

  it('Lenis zeroes its clock when the idle loop wakes (the first-frame jump)', () => {
    // Without this, the first frame of a gesture after the idle stop saw the
    // whole idle gap as one frame and the 1.4s tween finished instantly:
    // measured on production as 100% of a wheel step in a single frame.
    const start = layout.slice(layout.indexOf('function startLoop()'));
    expect(start.slice(0, 900)).toContain('if (!loopOn) lenis.time = 0;');
  });

  it('heroes are full-bleed: the hero caps no longer cap', () => {
    expect(css).toMatch(/\.hero-cap-2048,\s*\.hero-cap-2400 \{ max-width: none; \}/);
    expect(css).not.toContain('.hero-cap-2048 { max-width: 2048px; }');
  });

  it('the opening photograph slides under a shade header that cannot draw a hairline', () => {
    expect(css).toContain('[data-hero-under] { margin-top: calc(-1 * var(--header-h)); }');
    const rest = css.slice(css.indexOf('#site-header:not(.scrolled) {'));
    expect(rest.slice(0, 600)).toContain('background-origin: border-box;');
    expect(rest.slice(0, 600)).toContain('backdrop-filter: none;');
    expect(header).toContain("setProperty('--header-h'");
  });
});

describe('hazard locks: scroll smoothness on the enforcement story (2026-11-25)', () => {
  // Owner: "a slight stutter when scrolling". Measured at 120 Hz: frames to
  // 158 ms on /work/enforcement-gates/. Causes, each locked here:
  const css = readFileSync(join(SRC, 'styles', 'enforcement-story.css'), 'utf8');
  const story = readFileSync(join(SRC, 'scripts', 'enforcement-story.ts'), 'utf8');
  const scrub = readFileSync(join(SRC, 'scripts', 'scrub.ts'), 'utf8');
  it('dots dim through fill/stroke opacity (--k), never element opacity (one layer per SVG dot)', () => {
    const focus = css.match(/\[data-focus='missed'\] \.d:not\(\.is-missed\) \{[^}]*\}/)?.[0] ?? '';
    expect(focus).toContain('--k:');
    expect(focus).not.toMatch(/(^|[^-])opacity:/);
    const dotTransition = css.match(/\.enf-fig\.is-scrolly \.d \{\s*transition:[^}]*\}/)?.[0] ?? '';
    expect(dotTransition).not.toMatch(/[^-]opacity \d/);
    expect(css).toMatch(/\[data-dimming='true'\] \.d \{\s*transition: none;/);
  });
  it('the story writes only changed values: rounded vars, cached dot transforms', () => {
    expect(story).toContain('function setVar(');
    expect(story).not.toMatch(/css\.setProperty\('--show/);
    expect(story).toMatch(/if \(last\[i\] !== tf\)/);
  });
  it('the scrub engine reads every scene before writing, and never reads styles per frame', () => {
    expect(scrub).toContain('headerCache');
    expect(scrub).toMatch(/progress\[i\] = progressOf\(scenes\[i\], vh\)/);
  });
});

describe('hazard locks: wave 1 fluidity and zero-waste viewer (2026-11-26)', () => {
  const liquid = readFileSync(join(SRC, 'components', 'LiquidPlate.astro'), 'utf8');
  const galleryPage = readFileSync(join(SRC, 'pages', 'photography', 'archive.astro'), 'utf8');
  const galleryScript = readFileSync(join(SRC, 'scripts', 'photography-gallery.ts'), 'utf8');
  const base = readFileSync(join(SRC, 'layouts', 'BaseLayout.astro'), 'utf8');

  it('LiquidPlate attaches its SVG displacement filter only while warping and composites scanlines via transform', () => {
    // Even with constant scale, an attached feTurbulence + feDisplacementMap
    // filter on /beyond dropped scroll through #texture to 20-30 fps (33-50ms
    // frames on warm scroll). Attaching .is-warping only on hover/decay holds
    // 0 frames > 25ms (max 16.8ms) and 0 idle rAF ticks.
    expect(liquid).toContain('.liquid-plate.is-fine.is-warping .liquid-plate__img');
    expect(liquid).not.toMatch(/\.liquid-plate\.is-fine\s+\.liquid-plate__img\[/);
    expect(liquid).toContain("fig.classList.remove('is-warping')");
    expect(liquid).toContain('translateY(102%)');
    expect(liquid).not.toContain('100% { top: 102%');
  });

  it('photography lightbox serves AVIF primary and suppresses unused slug HTML hover-prefetch on tiles', () => {
    expect(galleryPage).toContain('id="lightbox-source-avif"');
    expect(galleryPage).toContain('data-astro-prefetch="false"');
    expect(galleryPage).toContain('data-lb-avif=');
    expect(galleryScript).toContain("document.getElementById('lightbox-source-avif')");
    expect(galleryScript).toContain("im.decoding = 'async'");
  });

  it('back-to-top routes through Lenis when active and case studies sit between /work and /beyond on the spatial strip', () => {
    const motion = readFileSync(join(SRC, 'lib/motion.ts'), 'utf8');
    expect(motion).toContain('lenis.scrollTo(0)');
    expect(base).toContain('bindMotionRuntime');
    expect(base).toContain("clean.startsWith('/work/')");
    expect(base).toContain("from 'astro/virtual-modules/prefetch.js'");
  });
});

describe('hazard locks: phase 2 photo-room cohesion, lightbox room link & damped disclosure (2026-11-26)', () => {
  const galleryPage = readFileSync(join(SRC, 'pages', 'photography', 'archive.astro'), 'utf8');
  const galleryStyles = readFileSync(join(SRC, 'components', 'PhotographyGalleryStyles.astro'), 'utf8');
  const galleryScript = readFileSync(join(SRC, 'scripts', 'photography-gallery.ts'), 'utf8');
  const slugPage = readFileSync(join(SRC, 'pages', 'photography', '[slug].astro'), 'utf8');
  const xpScript = readFileSync(join(SRC, 'scripts', 'experience.ts'), 'utf8');
  const resumeBytes = readFileSync(join(ROOT, 'public', 'files', 'John-D-Williams-Resume.pdf'));

  it('lightbox placard links to the active /photography/<slug>/ room and dissolves cleanly on idle', () => {
    expect(galleryPage).toContain('id="lightbox-detail"');
    expect(galleryScript).toContain("document.getElementById('lightbox-detail')");
    expect(galleryStyles).toContain(':global(#lightbox.idle .glass-plate-lb)');
  });

  it('photo rooms take their light from the photograph, never a category hue, and carry no orphaned print-frame code', () => {
    expect(slugPage).not.toContain('70, 100, 160');
    expect(slugPage).not.toContain('160, 120, 60');
    expect(slugPage).not.toContain('50, 130, 140');
    expect(slugPage).not.toContain('categoryColors');
    expect(slugPage).toContain('const room = roomLight(image.file);');
    expect(slugPage).not.toContain('id="print-frame"');
    expect(slugPage).not.toContain('initPrintPreview');
  });

  it('the experience record folds nothing away, so its script only links rows and spans; the resume links the case studies', () => {
    // Until 2026-12-28 the rows were <details> with a WAAPI fallback for Safari.
    expect(xpScript).not.toMatch(/details|\.animate\(/);
    expect(xpScript).toContain("classList.toggle('is-lit'");
    const pdfLatin1 = resumeBytes.toString('latin1');
    expect(pdfLatin1).toContain('thejohndwilliams.com/work/signal-triage');
  });
});

describe('hazard locks: phase 3 continuity rail, gallery return memory, Connect AVIF & console permalinks (2026-11-26)', () => {
  const header = readFileSync(join(SRC, 'components', 'Header.astro'), 'utf8');
  const home = readFileSync(join(SRC, 'pages', 'index.astro'), 'utf8');
  const slugPage = readFileSync(join(SRC, 'pages', 'photography', '[slug].astro'), 'utf8');
  const galleryScript = readFileSync(join(SRC, 'scripts', 'photography-gallery.ts'), 'utf8');
  const enfScript = readFileSync(join(SRC, 'scripts', 'enforcement-gates.ts'), 'utf8');
  const sigScript = readFileSync(join(SRC, 'scripts', 'signal-triage-console.ts'), 'utf8');
  const redirects = readFileSync(join(ROOT, 'public', '_redirects'), 'utf8');

  it('all five case studies carry the Next case study continuity cycle and Header lights parent rooms on subroutes', () => {
    const cycle: Array<[string, string]> = [
      ['enforcement-gates.astro', 'href="/work/verification-gate/"'],
      ['verification-gate.astro', 'href="/work/figure-proof/"'],
      ['figure-proof.astro', 'href="/work/agent-governance/"'],
      ['agent-governance.astro', 'href="/work/signal-triage/"'],
      ['signal-triage.astro', 'href="/work/enforcement-gates/"'],
    ];
    for (const [file, target] of cycle) {
      const body = readFileSync(join(SRC, 'pages', 'work', file), 'utf8');
      expect(body, file).toContain('class="enf-next"');
      expect(body, file).toContain(target);
    }
    expect(header).toContain("currentPath.startsWith(`${baseHref}/`)");
    expect(header).toContain("aria-current={isExact ? 'page' : undefined}");
  });

  it('photo rooms record return slug and gallery restores tile position on return', () => {
    expect(slugPage).toContain('data-photo-return={body ? \'\' : image.file}');
    expect(readFileSync(join(SRC, 'scripts/photo-detail.ts'), 'utf8')).toContain("sessionStorage.setItem('jw-return-photo'");
    expect(galleryScript).toContain("sessionStorage.getItem('jw-return-photo')");
  });

  it('the time-of-day hero includes the mid tier, and the four social links stand in the footer (2026-12-26)', () => {
    expect(readFileSync(join(SRC, '..', 'public', 'js', 'hour.js'), 'utf8')).toContain("['thumb', 'mid', 'gallery', 'hero']");
    const footer = readFileSync(join(SRC, 'components', 'Footer.astro'), 'utf8');
    expect(footer).toContain('socialLinks.map');
    expect(home).not.toContain('connectAvif');
  });

  it('interactive consoles sync non-default state via replaceState and redirects cover /resume and /security.txt', () => {
    expect(enfScript).toContain('window.history.replaceState');
    expect(sigScript).toContain('window.history.replaceState');
    expect(redirects).toMatch(/^\/resume\s+\/files\/John-D-Williams-Resume\.pdf\s+301$/m);
    expect(redirects).toMatch(/^\/security\.txt\s+\/\.well-known\/security\.txt\s+301$/m);
  });
});

describe('hazard locks: phase 4 whitepaper print, RSS syndication, viewer deep links & hardened LHCI (2026-11-26)', () => {
  const baseLayout = readFileSync(join(SRC, 'layouts', 'BaseLayout.astro'), 'utf8');
  const printCss = readFileSync(join(SRC, 'styles', 'case-study-print.css'), 'utf8');
  const rssTs = readFileSync(join(SRC, 'pages', 'rss.xml.ts'), 'utf8');
  const photoIndex = readFileSync(join(SRC, 'pages', 'photography', 'archive.astro'), 'utf8');
  const galleryScript = readFileSync(join(SRC, 'scripts', 'photography-gallery.ts'), 'utf8');
  const privacy = readFileSync(join(SRC, 'pages', 'privacy.astro'), 'utf8');
  const linksPage = readFileSync(join(SRC, 'pages', 'links.astro'), 'utf8');
  const notFound = readFileSync(join(SRC, 'pages', '404.astro'), 'utf8');
  const redirects = readFileSync(join(ROOT, 'public', '_redirects'), 'utf8');
  const llms = readFileSync(join(ROOT, 'public', 'llms.txt'), 'utf8');
  const lhci = JSON.parse(readFileSync(join(ROOT, '.lighthouserc.json'), 'utf8'));

  it('all five case studies import case-study-print.css and assign unique section ids', () => {
    expect(printCss).toContain('@media print');
    expect(printCss).toContain('break-inside: avoid');
    for (const file of ['enforcement-gates.astro', 'verification-gate.astro', 'figure-proof.astro', 'agent-governance.astro', 'signal-triage.astro']) {
      const body = readFileSync(join(SRC, 'pages', 'work', file), 'utf8');
      expect(body, file).toContain("import '../../styles/case-study-print.css'");
      const unanchored = body.match(/<section class="enf-block(?![^>]*\bid=)/g) || [];
      expect(unanchored, `${file} has .enf-block without id`).toEqual([]);
      const ids = Array.from(body.matchAll(/<section class="enf-block[^"]*" id="([^"]+)"/g), (m) => m[1]);
      expect(ids.length, file).toBeGreaterThanOrEqual(6);
      expect(new Set(ids).size, `${file} duplicate section ids`).toBe(ids.length);
    }
  });

  it('RSS 2.0 feed, head autodiscovery, /feed.xml + /atom.xml redirects and llms.txt stay wired', () => {
    expect(rssTs).toContain("Content-Type': 'application/rss+xml");
    expect(rssTs).not.toContain('—');
    expect(baseLayout).toContain('type="application/rss+xml"');
    expect(redirects).toMatch(/^\/feed\.xml\s+\/rss\.xml\s+301$/m);
    expect(redirects).toMatch(/^\/atom\.xml\s+\/rss\.xml\s+301$/m);
    expect(llms).toContain('https://thejohndwilliams.com/rss.xml');
  });

  it('photography viewer carries frame counter and shareable ?photo= deep-link sync', () => {
    expect(photoIndex).toContain('id="lightbox-count"');
    expect(galleryScript).toContain("url.searchParams.set('photo', slug)");
    expect(galleryScript).toContain("new URLSearchParams(window.location.search).get('photo')");
  });

  it('Privacy disclosure, Links AVIF parity, 404 wayfinding and LHCI error gates stay locked', () => {
    expect(privacy).toMatch(/const lastUpdated = '\d{4}-\d{2}-\d{2}'/);
    expect(privacy).toContain('href="/use-and-credit/"');
    for (const name of ['linkedin', 'github', 'instagram', 'behance']) {
      expect(existsSync(join(ROOT, 'public', 'images', 'links', `${name}-240.avif`)), `${name}-240.avif`).toBe(true);
    }
    // The way on from a missing page is home; the rooms are in the header.
    expect(notFound).toContain('Return home');
    const urls: string[] = lhci.ci.collect.url;
    expect(urls).toContain('http://localhost/work/enforcement-gates/index.html');
    expect(urls).toContain('http://localhost/work/signal-triage/index.html');
    expect(lhci.ci.assert.assertions['categories:performance'][0]).toBe('error');
    expect(lhci.ci.assert.assertions['categories:best-practices'][0]).toBe('error');
    expect(lhci.ci.assert.assertions['color-contrast'][0]).toBe('error');
  });
});
