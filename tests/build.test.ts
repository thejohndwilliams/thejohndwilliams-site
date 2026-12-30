// @vitest-environment node
// This suite shells out + reads dist/ — it needs real node builtins. Under
// the global happy-dom environment, vite externalizes node: imports and the
// suite dies at import ("No such built-in module"). That failure was long
// misdiagnosed as a node-version problem. Pinned 2026-06-11.
import { describe, it, expect, beforeAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';
import { totalImages } from '../src/data/photography';
import { BODIES, clock } from '../src/data/bodies';

const distDir = path.join(process.cwd(), 'dist');

describe('Astro Build', () => {
  it('creates a dist directory', () => {
    expect(fs.existsSync(distDir)).toBe(true);
  });

  it('generates index.html', () => {
    const indexPath = path.join(distDir, 'index.html');
    expect(fs.existsSync(indexPath)).toBe(true);
  });

  it('generates all page HTML files', () => {
    const pages = ['about', 'work', 'photography'];
    pages.forEach((page) => {
      const pagePath = path.join(distDir, page, 'index.html');
      expect(fs.existsSync(pagePath)).toBe(true);
    });
  });

  it('generates the 404 page', () => {
    const notFoundPath = path.join(distDir, '404.html');
    expect(fs.existsSync(notFoundPath)).toBe(true);
  });

  it('generates a sitemap-index.xml from @astrojs/sitemap', () => {
    const sitemapPath = path.join(distDir, 'sitemap-index.xml');
    expect(fs.existsSync(sitemapPath)).toBe(true);
  });

  it('sitemap includes Google Images image:image entries for photography', () => {
    const sitemapPath = path.join(distDir, 'sitemap-0.xml');
    expect(fs.existsSync(sitemapPath)).toBe(true);
    const xml = fs.readFileSync(sitemapPath, 'utf-8');
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    // 56 canonical photographs × (gallery index + 56 detail pages) = 112 entries.
    const matches = xml.match(/<image:image>/g) || [];
    expect(matches.length).toBeGreaterThanOrEqual(112);
    // Spot-check: hero image URL present with caption.
    expect(xml).toContain('/images/photography/hero/');
    expect(xml).toContain('<image:caption>');
    expect(xml).toContain('<image:license>');
  });

  it('emits /beyond/surface/ carrying the relief render set', () => {
    // The page is only worth shipping if the renders ship with it. These
    // assets are produced OUTSIDE the repo (relief_render.py needs a
    // panel-resolution depth pass and a ~900 KB luminance plate per frame),
    // so nothing in the build regenerates them: a careless `git clean` or a
    // partial copy would leave a page of broken frames with a green build.
    expect(fs.existsSync(path.join(distDir, 'beyond', 'surface', 'index.html'))).toBe(true);

    const relief = path.join(distDir, 'images', 'relief');
    expect(fs.existsSync(relief)).toBe(true);
    for (const mm of [1, 2, 3, 4, 6, 9, 14]) {
      expect(fs.existsSync(path.join(relief, `depth-${mm}mm-w1240.avif`))).toBe(true);
      expect(fs.existsSync(path.join(relief, `depth-${mm}mm-w1240.webp`))).toBe(true);
    }
    for (const size of ['16x20', '20x24', '24x36']) {
      expect(fs.existsSync(path.join(relief, `edition-${size}.avif`))).toBe(true);
      expect(fs.existsSync(path.join(relief, `edition-${size}.webp`))).toBe(true);
    }
    // Poster still: the LCP candidate and the reduced-motion visitor's frame.
    expect(fs.existsSync(path.join(relief, 'sweep-still.avif'))).toBe(true);

    // The sweep itself. Budgeted at ~1.5 MB, roughly six gallery heroes, and
    // only fetched on intersection. If a re-encode blows past 3 MB the lazy
    // gate stops being enough and the budget decision needs revisiting.
    const mp4 = path.join(distDir, 'video', 'relief-sweep.mp4');
    expect(fs.existsSync(mp4)).toBe(true);
    expect(fs.statSync(mp4).size).toBeLessThan(3 * 1024 * 1024);
  });

  it('does NOT emit /writing — page was removed', () => {
    const writingPath = path.join(distDir, 'writing', 'index.html');
    expect(fs.existsSync(writingPath)).toBe(false);
  });

  it('generates per-photo OG images under /og/photography/', () => {
    // Tier 2 item 3: per-photo dynamic OG so link unfurls on Twitter, iMessage,
    // LinkedIn, Slack and Discord show the actual photograph rather than the
    // default portrait. Script: scripts/build-og-images.mjs, invoked by the
    // `build` npm script after `astro build`.
    const ogDir = path.join(distDir, 'og', 'photography');
    expect(fs.existsSync(ogDir)).toBe(true);

    const jpgs = fs.readdirSync(ogDir).filter((f) => f.endsWith('.jpg'));
    // 56 canonical slugs (first-seen-wins) — same count the sitemap asserts.
    expect(jpgs.length).toBeGreaterThanOrEqual(56);

    // Spot-check a canonical slug from each category.
    const spotChecks = [
      '7r52326.jpg',                      // sky featured
      '7r51025-enhanced-sr.jpg',          // earth featured
      '7r50674-enhanced-sr.jpg',          // water featured
      'img-7576-enhanced.jpg',            // structure featured
      'img-0132.jpg',                     // light-only canonical
    ];
    for (const f of spotChecks) {
      expect(fs.existsSync(path.join(ogDir, f))).toBe(true);
    }

    // File-size sanity: JPEGs should be 20 KB–400 KB each. Anything larger
    // than 500 KB means overlay compositing regressed; anything <5 KB
    // means sharp failed silently and produced a stub.
    for (const f of jpgs) {
      const size = fs.statSync(path.join(ogDir, f)).size;
      expect(size).toBeGreaterThan(5_000);
      expect(size).toBeLessThan(500_000);
    }
  });

  it('each body of work is a page with every photograph on it, and its photographs lead back', () => {
    const front = fs.readFileSync(path.join(distDir, 'photography/index.html'), 'utf-8');
    for (const b of BODIES) {
      expect(front).toContain(`href="/photography/${b.slug}/"`);
      const page = fs.readFileSync(path.join(distDir, 'photography', b.slug, 'index.html'), 'utf-8');
      expect(fs.existsSync(path.join(distDir, 'og/pages', `${b.slug}.jpg`))).toBe(true);
      for (const p of b.plates) {
        expect(page).toContain(`href="/photography/${p.file}/"`);
        const own = fs.readFileSync(path.join(distDir, 'photography', p.file, 'index.html'), 'utf-8');
        expect(own).toContain(`href="/photography/${b.slug}/${p.file === b.opens ? '' : `#${p.file}`}"`);
        expect(own).toContain(clock(p.taken));
      }
    }
  });

  it('photo detail pages reference the generated OG JPEG, not the WebP hero', () => {
    // Verify the [slug].astro wiring survived — an accidental revert to
    // `/images/photography/hero/<slug>.webp` would silently degrade
    // LinkedIn/iMessage unfurls (those renderers won't display WebP).
    const detailPath = path.join(distDir, 'photography', '7r52326', 'index.html');
    expect(fs.existsSync(detailPath)).toBe(true);
    const html = fs.readFileSync(detailPath, 'utf-8');
    expect(html).toContain('/og/photography/7r52326.jpg');
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
  });

  it('generates page-level OG JPEGs and wires them into top-level pages', () => {
    // 2026-07-01 web review: /, /photography, /work, /about pointed og:image
    // at 2400×1600 WebP heroes — LinkedIn (the primary professional share
    // surface) does not reliably render WebP unfurls. Top-level pages now use
    // the same 1200×630 JPEG pipeline as photo detail pages.
    const pagesDir = path.join(distDir, 'og', 'pages');
    for (const f of ['home.jpg', 'photography.jpg', 'work.jpg', 'about.jpg',
      'enforcement-gates.jpg', 'agent-governance.jpg', 'verification-gate.jpg', 'signal-triage.jpg', 'figure-proof.jpg']) {
      expect(fs.existsSync(path.join(pagesDir, f))).toBe(true);
    }
    const pairs: Array<[string, string]> = [
      ['index.html', '/og/pages/home.jpg'],
      [path.join('photography', 'index.html'), '/og/pages/photography.jpg'],
      [path.join('work', 'index.html'), '/og/pages/work.jpg'],
      [path.join('about', 'index.html'), '/og/pages/about.jpg'],
      // 2026-11-25: each case study shares its own preview, not the Work card.
      [path.join('work', 'enforcement-gates', 'index.html'), '/og/pages/enforcement-gates.jpg'],
      [path.join('work', 'agent-governance', 'index.html'), '/og/pages/agent-governance.jpg'],
      [path.join('work', 'verification-gate', 'index.html'), '/og/pages/verification-gate.jpg'],
      [path.join('work', 'signal-triage', 'index.html'), '/og/pages/signal-triage.jpg'],
      [path.join('work', 'figure-proof', 'index.html'), '/og/pages/figure-proof.jpg'],
    ];
    for (const [rel, og] of pairs) {
      const html = fs.readFileSync(path.join(distDir, rel), 'utf-8');
      expect(html).toContain(og);
      expect(html).toContain('property="og:image:width" content="1200"');
      expect(html).toContain('property="og:image:height" content="630"');
    }
  });

  it('each link picture carries the words of its own page, in the site\'s own letters (2026-12-29)', () => {
    const scripts = path.join(__dirname, '..', 'scripts');
    const cards: { slug: string; hero: string; line: string }[] = JSON.parse(fs.readFileSync(path.join(scripts, 'og-cards.json'), 'utf-8'));
    const type = JSON.parse(fs.readFileSync(path.join(scripts, 'og-type.json'), 'utf-8'));
    for (const c of cards) expect(type.lines[c.line], `run scripts/og-type.py: ${c.line}`).toBeTruthy();
    for (const slug of ['enforcement-gates', 'agent-governance', 'verification-gate', 'signal-triage', 'figure-proof']) {
      const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'pages', 'work', `${slug}.astro`), 'utf-8');
      const card = cards.find((c) => c.slug === slug)!;
      expect(card.line).toBe(src.match(/const pageTitle = '([^']+)'/)?.[1]);
      expect(card.hero, `${slug} opens on another photograph`).toBe(src.match(/const HERO = '([^']+)'/)?.[1]);
    }
    // Text would be set in whatever serif the build server has: DejaVu, live, unseen for months.
    // Nothing is laid over the photograph, and none of it is cropped away.
    const og = fs.readFileSync(path.join(scripts, 'build-og-images.mjs'), 'utf-8');
    expect(og).not.toMatch(/<text|font-family|linearGradient|modulate|fit: 'cover'/);
  });

  it('Home names the site and About is the page about him, for search engines (2026-12-29)', () => {
    const ld = (rel: string) => {
      const html = fs.readFileSync(path.join(distDir, rel), 'utf-8');
      return JSON.parse(html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)![1]);
    };
    expect(fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')).toMatch(/og:image" content="https:\/\/thejohndwilliams\.com\/og\/pages\/home\.jpg\?v=\d+"/);
    const [site, john] = ld('index.html')['@graph'];
    expect(site).toMatchObject({ '@type': 'WebSite', name: 'John D. Williams', url: 'https://thejohndwilliams.com/' });
    expect(john).toMatchObject({ '@type': 'Person', name: 'John D. Williams' });
    const about = ld('about/index.html');
    expect(about['@type']).toBe('ProfilePage');
    expect(about.mainEntity['@id']).toBe(john['@id']);
    expect(ld('work/index.html')['@id']).toBe(john['@id']);
  });

  it('LCP preload is AVIF-only and the shared CSS bundle ships as an external <link>', () => {
    // (a) 2026-07-01: dual-format preloads made evergreen browsers download
    //     the LCP image twice (~108 KB desktop / ~36 KB mobile). AVIF-only is
    //     deliberate — non-AVIF engines fall back to <picture> discovery.
    // (b) 2026-07-02 incident lock: inlineStylesheets 'always' split the
    //     site-wide bundle into per-page inline subsets that LOST the
    //     photography lightbox's presentation rules, and view-transition
    //     head swaps dropped scoped <style> tags on aborted transitions.
    //     The external /_assets bundle is the transition-safe delivery.
    //     Read the astro.config comment before touching this.
    const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    // Home preloads no photograph: which one it needs depends on the hour.
    expect(html).not.toMatch(/rel="preload" as="image"/);
    const front = fs.readFileSync(path.join(distDir, 'photography', 'index.html'), 'utf-8');
    expect(front).toMatch(/rel="preload" as="image" type="image\/avif"/);
    expect(front).not.toMatch(/rel="preload" as="image" type="image\/webp"/);
    expect(html).toMatch(/<link rel="stylesheet" href="\/_assets\//);
    expect(html).toContain('rel="stylesheet" href="/hdr-palette.css"');
  });

  it('robots.txt blocks training crawlers but allows user-triggered AI fetchers', () => {
    // 2026-07-01 decision: ChatGPT-User / Perplexity-User / OAI-SearchBot are
    // user-triggered fetchers, not training crawlers. Blocking them broke the
    // /llms.txt invitation (a recruiter asking an assistant about the site got
    // nothing). Training bots stay blocked.
    const robots = fs.readFileSync(path.join(distDir, 'robots.txt'), 'utf-8');
    for (const bot of ['GPTBot', 'ClaudeBot', 'CCBot', 'PerplexityBot', 'Google-Extended', 'Bytespider']) {
      expect(robots).toContain(`User-agent: ${bot}\nDisallow: /`);
    }
    for (const bot of ['ChatGPT-User', 'Perplexity-User', 'OAI-SearchBot']) {
      expect(robots).not.toContain(`User-agent: ${bot}`);
    }
  });

  it('emits per-frame KineticPlate geometry and keeps /about lean (no inline grids)', () => {
    // v10: KineticPlate fetches geometry from /data/kinetic/<id>.json instead of
    // inlining a ~80-130 KB data-plate attribute per plate. /about keeps one
    // plate beside Background; before extraction its HTML was ~336 KB.
    const earthGeom = path.join(distDir, 'data', 'kinetic', 'earth.json');
    expect(fs.existsSync(earthGeom)).toBe(true);
    const parsed = JSON.parse(fs.readFileSync(earthGeom, 'utf-8'));
    expect(parsed.grid.length).toBe(parsed.cols * parsed.rows);
    const aboutHtml = fs.readFileSync(path.join(distDir, 'about', 'index.html'), 'utf-8');
    expect(aboutHtml).not.toContain('data-plate=');
    // Ceiling raised 80 KB → 128 KB on 2026-07-01: inlineStylesheets 'always'
    // adds the page's full stylesheet (~40 KB raw, ~4 KB over brotli) to the
    // HTML in exchange for killing the render-blocking CSS request. The real
    // guard against re-inlined plate grids is the data-plate check above —
    // a single regressed plate would blow past this ceiling anyway.
    expect(aboutHtml.length).toBeLessThan(128_000);
  });

});

describe('Generated HTML Content', () => {
  let indexHtml: string;
  let aboutHtml: string;
  let workHtml: string;
  let photographyHtml: string;

  beforeAll(async () => {
    indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    aboutHtml = fs.readFileSync(path.join(distDir, 'about', 'index.html'), 'utf-8');
    workHtml = fs.readFileSync(path.join(distDir, 'work', 'index.html'), 'utf-8');
    photographyHtml = fs.readFileSync(path.join(distDir, 'photography', 'archive', 'index.html'), 'utf-8');
  }, 60000);

  describe('Reachability of /beyond (the experiments wing)', () => {
    it('every top-level surface that should reach the object axis does', () => {
      // /relief shipped orphaned: one 12px muted line at the bottom of
      // /photography was the site's only inbound link to a top-level URL.
      // Source locks live in hazards.test.ts; this one proves the links
      // survive the build.
      expect(indexHtml).toMatch(/href="\/beyond\/?"/);
      expect(workHtml).toMatch(/href="\/beyond\/?"/);
      expect(photographyHtml).toMatch(/href="\/beyond\/?"/);
    });
  });

  describe('Homepage', () => {
    it('contains the site title', () => {
      expect(indexHtml).toContain('John D. Williams');
    });

    it('contains navigation links', () => {
      expect(indexHtml).toContain('href="/about/"');
      expect(indexHtml).toContain('href="/work/"');
      expect(indexHtml).toContain('href="/photography/"');
    });

    it('contains social links in the footer', () => {
      expect(indexHtml).toContain('linkedin.com');
      expect(indexHtml).toContain('github.com');
    });

    it('uses <picture> with AVIF source for the hero', () => {
      expect(indexHtml).toContain('image/avif');
      expect(indexHtml).toContain('7r52326.avif');
    });
  });

  describe('About Page', () => {
    it('contains the about page title', () => {
      expect(aboutHtml).toContain('About');
    });

    it('contains biographical content', () => {
      expect(aboutHtml).toContain('data');
    });

    it('uses the shared multi-stop hero-scrim-left rule with no inline left-to-right gradient', () => {
      // 2026-11-24 second pass (owner): the full-bleed portrait hero is
      // restored. 2026-11-25 ruling: Home, About, Work and 404 share one
      // .hero-scrim-left CSS rule (no extra grain over the photographs).
      // Gradient starts semi-transparent (0.92, not solid black) and fades
      // to fully transparent so the photograph breathes.
      const notFoundHtml = fs.readFileSync(path.join(distDir, '404.html'), 'utf-8');
      // 2026-12-28: every main room reads from the foot of its photograph
      // instead (opening__scrim, src/styles/global.css), so the frame stays
      // open. The 404 keeps the side scrim.
      for (const html of [aboutHtml, workHtml]) expect(html).toContain('opening__scrim');
      for (const html of [notFoundHtml]) {
        expect(html).toContain('hero-scrim-left');
        expect(html).not.toContain('linear-gradient(to right');
      }
      expect(indexHtml).not.toContain('linear-gradient(to right');
      expect(aboutHtml).not.toContain('about-print');
      const assetsDir = path.join(distDir, '_assets');
      const css = fs.readdirSync(assetsDir)
        .filter((f) => f.endsWith('.css'))
        .map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf-8'))
        .join('\n');
      const rule = css.match(/\.hero-scrim-left\{[^}]*\}/);
      expect(rule, '.hero-scrim-left rule missing from shipped CSS').toBeTruthy();
      const body = (rule as RegExpMatchArray)[0];
      expect(body).toMatch(/#0a0a0aeb|rgba\(10,\s*10,\s*10,\s*\.?92\)/);
      expect(body).toMatch(/#0a0a0a00|rgba\(10,\s*10,\s*10,\s*0\)/);
      const stops = body.match(/#0a0a0a[0-9a-f]{2}|rgba\(/gi) || [];
      expect(stops.length).toBeGreaterThanOrEqual(5);
    });

    it('uses <picture> with AVIF for the portrait hero', () => {
      expect(aboutHtml).toContain('image/avif');
      expect(aboutHtml).toContain('john-portrait-bw.avif');
    });
  });

  describe('Work Page', () => {
    it('contains project information', () => {
      // 2026-11-24 cohesion pass: three case studies, then coursework.
      expect(workHtml).toContain('Adversarial Verification for AI Claims');
      expect(workHtml).toContain('href="/work/verification-gate/"');
      expect(workHtml).not.toContain('Job Application Analytics');
      expect(workHtml).not.toContain('Identified actionable patterns');
    });

    // Owner order 2026-10-25: the queue-forecast project is erased from the
    // public site and its repository retired. This lock keeps it gone - the
    // card named employer customer verticals and a production claim.
    it('work: the retired queue-forecast project never returns', () => {
      expect(workHtml).not.toContain('Queue Forecast');
      expect(workHtml).not.toContain('queue-forecast-dashboard');
    });

    it('contains technology tags', () => {
      expect(workHtml).toContain('Python');
    });

    it('links and locks the agent governance case study', () => {
      expect(workHtml).toContain('href="/work/agent-governance/"');
      const html = fs.readFileSync(path.join(distDir, 'work', 'agent-governance', 'index.html'), 'utf8');
      // 2026-11-24: rebuilt in the case-study grammar. Short title in the h1;
      // no glass summary card.
      expect(html).toContain('<title>Human Oversight for a Multi-Agent System | John D. Williams</title>');
      expect(html).toMatch(/<meta name="description" content="How one person stays in control of a group of AI agents[^"]{60,}">/);
      expect(html).toMatch(/<h1[^>]*>Human Oversight for a Multi-Agent System<\/h1>/);
      expect(html).toContain('class="enf-meta"');
      expect(html).not.toContain('gov-summary');
      expect(html).not.toContain('\u2014');
      expect(html).toContain('Not endorsed by or affiliated with NIST or ISO.');
      expect(html).toContain('Mapped by theme, not certified');
      expect(html).toContain('/figures/gate-flow.svg');
      expect(html).toContain('/figures/audit-trail.svg');
      expect(html).toContain('/figures/controls-mapping.svg');
      expect(html).toContain('Invented entries, to show the form of the record.');
      expect(html).not.toMatch(/<style[\s\S]*?<\/style>/);
      expect(html).not.toMatch(/\sstyle="/);
      expect(html).not.toContain('#7E9CB8');
      expect(html).not.toContain('#7e9cb8');
      const gate = html.indexOf('/figures/gate-flow.svg');
      const audit = html.indexOf('/figures/audit-trail.svg');
      const map = html.indexOf('/figures/controls-mapping.svg');
      const worked = html.indexOf('A worked example');
      const shows = html.indexOf('What this shows');
      const disclaimer = html.lastIndexOf('Not endorsed by or affiliated with NIST or ISO.');
      expect(gate).toBeGreaterThan(html.indexOf('non-waivable rules'));
      expect(gate).toBeLessThan(html.indexOf('Rules are ranked'));
      expect(audit).toBeGreaterThan(worked);
      expect(map).toBeGreaterThan(shows);
      expect(map).toBeLessThan(disclaimer);
      const sitemap = fs.readFileSync(path.join(distDir, 'sitemap-0.xml'), 'utf8');
      expect(sitemap).toContain('/work/agent-governance/');
      expect(sitemap).not.toContain('\u2014');
    });
  });

  describe('Photography Page', () => {
    it('contains the photography title', () => {
      expect(photographyHtml).toContain('Photography');
    });

    it('serves gallery images through <picture> with AVIF sources', () => {
      const pictureCount = (photographyHtml.match(/<picture/g) ?? []).length;
      const avifCount = (photographyHtml.match(/image\/avif/g) ?? []).length;
      expect(pictureCount).toBeGreaterThanOrEqual(50);
      expect(avifCount).toBeGreaterThanOrEqual(pictureCount);
    });
  });
});

describe('SEO and Meta Tags', () => {
  let indexHtml: string;

  beforeAll(async () => {
    indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
  }, 60000);

  it('contains viewport meta tag', () => {
    expect(indexHtml).toContain('viewport');
  });

  it('contains charset declaration', () => {
    expect(indexHtml).toContain('UTF-8');
  });

  it('contains Open Graph tags', () => {
    expect(indexHtml).toContain('og:');
  });

  it('contains a title tag', () => {
    expect(indexHtml).toMatch(/<title>.*<\/title>/);
  });

  it('contains the updated default meta description', () => {
    // 2026-11-24 cohesion pass: one positioning line across hero, meta and links.
    expect(indexHtml).toContain('Operations and photographs, from Texas.');
    expect(indexHtml).not.toContain('threats on a network');
  });

  it('contains JSON-LD Person schema', () => {
    expect(indexHtml).toContain('"@type":"Person"');
  });

  it('inlines the Liquid Glass Tier 2 SVG displacement filter', () => {
    expect(indexHtml).toContain('id="glass-lens"');
    expect(indexHtml).toContain('feDisplacementMap');
  });

  it('ships the pointer-tracked specular listener (spotlight restored 2026-06-06)', () => {
    const assetsDir = path.join(distDir, '_assets');
    const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
    const jsBundle = jsFiles
      .map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf-8'))
      .join('\n');
    // Spotlight restored by design (2026-06-06): pointermove specular driver
    // writes --mx/--my for the radial highlight on glass-card and glass-panel.
    expect(jsBundle).toContain('--mx');
    expect(jsBundle).toContain('--my');
  });
});

describe('Liquid Glass CSS', () => {
  let cssBundle: string;

  beforeAll(async () => {
    // Collect shipped CSS from BOTH delivery modes so these material locks
    // hold regardless of inlineStylesheets: every external /_assets file
    // plus any inlined <style> blocks in the key pages. (2026-07-02: the
    // delivery mode reverted to external after the lightbox incident.)
    const assetsDir = path.join(distDir, '_assets');
    const external = fs.existsSync(assetsDir)
      ? fs.readdirSync(assetsDir)
          .filter((f) => f.endsWith('.css'))
          .map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf-8'))
      : [];
    const pages = [
      'index.html',
      path.join('photography', 'index.html'),
      path.join('work', 'index.html'),
      path.join('about', 'index.html'),
    ];
    const inline = pages
      .map((p) => fs.readFileSync(path.join(distDir, p), 'utf-8'))
      .flatMap((html) => Array.from(html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g), (m) => m[1]));
    cssBundle = external.concat(inline).join('\n');
  }, 60000);

  it('has the pointer-tracked specular spotlight (restored 2026-06-06)', () => {
    expect(cssBundle).toContain('var(--mx');
  });

  it('does NOT apply backdrop-filter: url(#glass-lens) — iOS Safari breaks on it', () => {
    // Tier 2 displacement was removed due to iOS Safari @supports
    // false-positive. If this ever comes back, gate on runtime JS
    // feature-detection rather than @supports.
    expect(cssBundle).not.toContain('url(#glass-lens)');
  });

  it('.glass-tabbar stays retired — the bottom tab bar was removed 2026-07 (collided with browser chrome); its material was dead CSS until the P3 sweep (2026-07-19)', () => {
    expect(cssBundle).not.toContain('.glass-tabbar');
  });

  it('defines the backlit-crystal chip lens (2026-06-10)', () => {
    expect(cssBundle).toContain('.chip-lens');
    expect(cssBundle).toContain('.cl-ring');
    expect(cssBundle).toContain('.cl-core');
  });

  it('extends the crystal control material to buttons site-wide', () => {
    // minifiers may collapse ::before to :before; accept either
    expect(cssBundle).toMatch(/\.glass-control::?before/);
    expect(cssBundle).not.toContain('.theme-toggle');
  });

  it('ships the chip lens markup on the photography rail', () => {
    const html = fs.readFileSync(
      path.join(distDir, 'photography', 'archive', 'index.html'),
      'utf-8'
    );
    // A2.1 owner ruling (2026-07-31): the capsule rail and its lens vessel
    // are retired from the category index - "way too loud... rethink the
    // entire pill aesthetic." The index is bare text; the lit word is the
    // selection. This lock now guards the ABSENCE of the vessel and the
    // presence of the bare list.
    expect(html).not.toContain('id="chip-lens"');
    expect(html).toContain('id="cat-list"');
    expect(html).toContain('cat-link');
  });

  it('respects prefers-reduced-motion for glass specular', () => {
    expect(cssBundle).toContain('prefers-reduced-motion');
  });

  it('ships the lightbox backdrop rule (transparent-lightbox incident, 2026-07-02)', () => {
    // The dialog's darkening is one arbitrary-value utility; when it fell
    // out of the shipped CSS the lightbox rendered as fog: backdrop-blur
    // over an undarkened page, page chrome visible through the overlay.
    // Exact emitted (minified) form — update deliberately if the minifier
    // or the alpha value changes:
    expect(cssBundle).toContain('bg-\\[\\#0a0a0a\\]\\/\\[0\\.92\\]{background-color:#0a0a0aeb}');
  });
});

describe('Glass lab bench (Glass Build B v1)', () => {
  it('builds the bench locally with all four materials', () => {
    const html = fs.readFileSync(path.join(distDir, 'glass-lab/index.html'), 'utf8');
    expect(html).toContain('data-glass-bench');
    expect((html.match(/data-gpill/g) || []).length).toBe(4); // 1 wall + 2 cloud + footer
    expect(html).toContain('field\u0020computation on a uniform grid'.replace('\u0020',' '));
    expect(html).toContain('noindex');
  });
});

describe('One piece of glass on a page (2026-12-27)', () => {
  it('home keeps it for the close: the opening is the photograph and three lines', () => {
    const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    expect((html.match(/data-gpill/g) || []).length).toBe(1); // footer Contact
    expect((html.match(/data-variant="c"/g) || []).length).toBe(1);
    expect(html.indexOf('data-gpill')).toBeGreaterThan(html.indexOf('<footer'));
  });
});

describe('Work: the record under the ram (owner order 2026-11-24)', () => {
  const work = () => fs.readFileSync(path.join(distDir, 'work/index.html'), 'utf8');

  it('opens on the verse, which hands to its title on one photograph (2026-12-29)', () => {
    const page = work();
    const order = ['id="case-studies"', 'data-xp ', 'data-passage', 'Isaiah 6:8', 'Film, then business, then operations.', 'data-xp-ribbon'].map((t) => page.indexOf(t));
    expect(order[0]).toBeGreaterThan(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Six entries, each with its line in sight: nothing is folded away (2026-12-28).
    expect(page.match(/data-xp-item=/g)?.length).toBe(6);
    expect(page.match(/class="xp-item__line"/g)?.length).toBe(6);
    expect(page).not.toContain('<details');
    expect(page.match(/data-xp-span=/g)?.length).toBe(6);
  });

  it('names SpaceX with title and years only (OPSEC ruling)', () => {
    const page = work();
    expect(page).toContain('Process Specialist');
    expect(page).toContain('SpaceX');
    for (const term of ['Starlink', 'Starshield', 'Customer Support Associate', 'Enterprise Associate', 'Enterprise Support', 'ITAR', 'Bastrop', 'Sprinklr', 'GPA']) {
      expect(page, term).not.toContain(term);
    }
    expect(page).not.toContain('—');
  });

  it('carries the Pennies to Dollars mark and the customer intelligence line (owner 2026-11-24)', () => {
    const page = work();
    const ptd = page.match(/<li class="xp-item" data-xp-item="pennies-to-dollars"[\s\S]*?<\/li>/)?.[0] ?? '';
    expect(ptd).toContain('xp-mark__svg--ptd');
    expect(ptd).not.toContain('xp-mark__mono');
    expect(ptd).toContain('Co-Founder, COO');
    expect(ptd).not.toContain('Technology Operations');
    const spacex = page.match(/<li class="xp-item" data-xp-item="spacex"[\s\S]*?<\/li>/)?.[0] ?? '';
    expect(spacex).toContain('Customer intelligence');
  });
});

describe('The spread (owner order 2026-08-01): the material takes its seats', () => {
  it('work: the practice strip sits under Selected Work', () => {
    const work = fs.readFileSync(path.join(distDir, 'work/index.html'), 'utf8');
    const heroIdx = work.indexOf('Selected Work');
    const stripIdx = work.indexOf('Case studies in controls, evidence and automated decisions.');
    expect(stripIdx).toBeGreaterThan(heroIdx);
    expect(stripIdx).toBeLessThan(work.indexOf('The Public Ledger'));
    expect(work).not.toContain('Consulting in data engineering');
    // Résumé back 2026-11-24 with the owner-approved PDF in the cleared framing.
    expect(work).toContain('Résumé (PDF)');
    // New name: browsers cached the 2026-10-25 301 on the old path forever.
    expect(work).toContain('href="/files/John-D-Williams-Resume.pdf"');
    expect(fs.existsSync(path.join(distDir, 'files', 'John-D-Williams-Resume.pdf'))).toBe(true);
    expect(fs.existsSync(path.join(distDir, 'files', 'Williams-John-D-Resume.pdf'))).toBe(false);
    const redirects = fs.readFileSync(path.join(process.cwd(), 'public/_redirects'), 'utf8');
    expect(redirects).toMatch(/^\/files\/Williams-John-D-Resume\.pdf\s+\/files\/John-D-Williams-Resume\.pdf\s+301$/m);
    expect(work).toContain('Case studies in controls, evidence and automated decisions by John D. Williams, with the record of where the work was done.');
    expect(work).not.toContain('writings and research to come');
    expect(work).not.toContain('The living resume of John D. Williams: data engineering, cybersecurity, and operations projects, with writings and research to come.');
    expect(work).toContain('Process Controls');
    expect(work).not.toContain('Forecasting tool for enterprise support operations');
  });
  it('about: the consulting card is retired; the way on is a word', () => {
    const about = fs.readFileSync(path.join(distDir, 'about/index.html'), 'utf8');
    expect(about).not.toContain('I take on select consulting work');
    expect(about).not.toContain('Resume (PDF)');
    expect(about).not.toContain('/files/Williams-John-D-Resume.pdf');
    // Only the footer's Contact is glass; More and the header's Contact are words.
    expect((about.match(/data-gpill/g) || []).length).toBe(1);
    expect(about).toContain('/data/kinetic/earth.json');
    expect(about).not.toContain('/data/kinetic/structure.json');
    expect(about).not.toContain('/data/kinetic/sky.json');
    // Elemental sequence (2026-11-24 second pass): Earth, Light, Water.
    // The element is the whole caption (2026-12-28, "say less").
    expect([...about.matchAll(/class="about-caption">([^<]+)</g)].map((m) => m[1])).toEqual(['Earth', 'Light', 'Water']);
    expect(about).not.toContain('Credentials &amp; Practice');
    expect(about).not.toContain('<h2>Outside of work</h2>');
  });
  it('beyond: one photograph, five names, and nothing to operate (2026-12-27)', () => {
    const html = fs.readFileSync(path.join(distDir, 'beyond/index.html'), 'utf8');
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    expect(main).not.toMatch(/<(canvas|video|button|input|template)\b/);
    expect((main.match(/<img\b/g) || []).length).toBe(6);
    expect((main.match(/class="way__name"/g) || []).length).toBe(5);
    expect(main).toContain('Cumulus cloud in late light');
    const words = main.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean);
    expect(words.length).toBeLessThanOrEqual(60);
    for (const href of ['/measured-light/', '/beyond/depth/', '/beyond/surface/', '/beyond/texture/', '/beyond/systems-atlas/']) {
      expect(main).toContain(`href="${href}"`);
      expect(fs.existsSync(path.join(distDir, href, 'index.html')), href).toBe(true);
    }
    // Old addresses still land on the right name.
    for (const id of ['light', 'depth', 'relief', 'texture', 'systems']) expect(main).toContain(`id="${id}"`);
  });
  it('the studies keep their figures, each on a page of its own', async () => {
    const read = (p: string) => fs.readFileSync(path.join(distDir, 'beyond', p, 'index.html'), 'utf8');
    const depth = read('depth');
    const live = depth.replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, '');
    // Nothing is mounted on first paint: a resting visit opens no depth WebGL context.
    expect((live.match(/class="kplate3d /g) || []).length).toBe(0);
    expect((live.match(/class="kinetic-plate /g) || []).length).toBe(0);
    expect((depth.match(/class="kplate3d /g) || []).length).toBe(4);
    expect((depth.match(/class="kinetic-plate /g) || []).length).toBe(4);
    expect((depth.match(/data-study-tpl=/g) || []).length).toBe(4);
    expect((live.match(/Hologram · stacked planes/g) || []).length).toBe(0);
    expect(depth).toContain('Hologram · stacked planes');
    expect(depth).toContain('Point cloud · true depth');
    expect(depth).not.toMatch(/id="depth-layers"[^>]*\shidden/);
    expect((depth.match(/id="depth-stack"/g) || []).length).toBe(1);
    expect((depth.match(/id="depth-separation"/g) || []).length).toBe(1);
    expect(depth).toContain('The photograph separated into five depth layers, far to near.');
    expect(depth).toContain('data-autoplay="0"');
    const surface = read('surface');
    expect(surface).toContain('Seven depths, one photograph.');
    expect((surface.match(/class="depth-scrub__frame/g) || []).length).toBe(2);
    expect(surface).toMatch(/<input[^>]*type="range"[^>]*max="6"[^>]*aria-valuetext="4 mm"[^>]*data-scrub-range/);
    const texture = read('texture');
    for (const file of ['img-2528', 'dsc-0014', 'dscf1022']) expect(texture).toContain(file);
    for (const [name, html] of [['Depth', depth], ['Surface', surface], ['Texture', texture], ['Beyond', fs.readFileSync(path.join(distDir, 'beyond/index.html'), 'utf8')]] as const) {
      const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
      expect((main.match(/<h1\b/g) || []).length, name).toBe(1);
      expect(main, name).not.toContain('—');
      expect(main, name).not.toContain('glass-chip-rail');
      for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
        const src = tag.match(/\bsrc="([^"]+)"/)?.[1] ?? tag.match(/\bdata-src="([^"]+)"/)?.[1];
        expect(src, tag).toBeTruthy();
        const meta = await sharp(path.join(process.cwd(), 'public', src!)).metadata();
        expect(String(meta.width), src).toBe(tag.match(/\bwidth="(\d+)"/)?.[1]);
        expect(String(meta.height), src).toBe(tag.match(/\bheight="(\d+)"/)?.[1]);
      }
    }
  });
  it('depth: draft figure is noindex, unlinked from the sitemap, and has no inline styles', () => {
    const html = fs.readFileSync(path.join(distDir, 'depth/index.html'), 'utf8');
    expect(html).toContain('noindex');
    expect(html).toContain('id="depth-stack"');
    expect(html).toContain('id="depth-separation"');
    expect(html).toContain('type="range"');
    expect(html).toContain('min="0"');
    expect(html).toContain('max="1"');
    expect(html).toContain('step="0.01"');
    expect(html).toContain('Layer separation');
    expect(html).toContain('>Replay<');
    expect(html).not.toContain('\u2014');
    expect(html).not.toMatch(/<style[\s\S]*?<\/style>/);
    expect(html).not.toMatch(/\sstyle="/);
    expect(html).not.toContain('KineticPlate');
    expect(html).toContain('fetchpriority="high"');
    expect(html).not.toContain('data-autoplay="0"');
    expect(html).toContain('/images/depth/w800/layer1.webp 800w');
    // The footer photograph (2026-12-26) offers its own tiers on every page.
    expect(html.slice(html.indexOf('<main'), html.indexOf('</main>'))).not.toContain('2400w');
    const lower = html.toLowerCase();
    // Sales wording stays banned. The nav label is Contact, and this page
    // sets inquire={false}, so that CTA is absent too. Same count: zero.
    for (const word of ['purchase', 'sale', 'price']) {
      expect(lower, word).not.toMatch(new RegExp(`\\b${word}\\b`));
    }
    expect(html).not.toContain('>Contact<');
    expect(html).not.toContain('aria-label="Contact"');
    const sitemap = fs.readFileSync(path.join(distDir, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).not.toContain('/depth');
    expect(sitemap).not.toContain('\u2014');
    const robots = fs.readFileSync(path.join(distDir, 'robots.txt'), 'utf8');
    expect(robots).toContain('Disallow: /depth');
  });

  it('summer: every page ships, out of the index and the sitemap, with a card and no missing picture', () => {
    const sitemap = fs.readFileSync(path.join(distDir, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).not.toContain('/summer');
    for (const [page, card] of [['', 'summer'], ['photography', 'summer-photography'], ['work', 'summer-work'], ['beyond', 'summer-beyond'], ['about', 'summer-about']]) {
      const html = fs.readFileSync(path.join(distDir, 'summer', page, 'index.html'), 'utf8');
      expect(html).toContain('content="noindex, nofollow"');
      expect(html).toContain(`/og/pages/${card}.jpg`);
      expect(html.match(/<h1[ >]/g)).toHaveLength(1);
      expect(html).not.toMatch(/<style|\u2014/);
      const files = new Set([...html.matchAll(/\/images\/summer\/[a-z0-9.-]+/g)].map((m) => m[0]));
      expect(files.size).toBeGreaterThan(5);
      for (const f of files) expect(fs.existsSync(path.join(distDir, f)), f).toBe(true);
    }
    // John, 2026-12-29: "some of the images are still repetitive". One photograph, one place.
    const hung = ['', 'photography', 'work', 'beyond', 'about'].flatMap((page) => [...new Set([...fs.readFileSync(path.join(distDir, 'summer', page, 'index.html'), 'utf8').matchAll(/\/summer\/(print-[a-z-]+)-\d/g)].map((m) => m[1]))]);
    expect(hung.filter((f, i) => hung.indexOf(f) !== i)).toEqual([]);
    // The studies carry the same findings by day as they do on /work/.
    const work = fs.readFileSync(path.join(distDir, 'summer/work/index.html'), 'utf8');
    for (const href of ['public-ledger', 'enforcement-gates', 'verification-gate', 'figure-proof', 'agent-governance', 'signal-triage']) expect(work).toContain(`/work/${href}/`);
  });

  it('plane of focus: ships, stays out of the sitemap, and carries no inline style or script', () => {
    const html = fs.readFileSync(path.join(distDir, 'plane-of-focus/index.html'), 'utf8');
    expect(html).toContain('The plane of focus');
    expect(html).toContain('Placeholder copy. For John or Steward to replace.');
    expect(html).toContain('Placeholder photograph. John will choose the header.');
    expect(html).toContain('https://github.com/jherr/depth-of-field');
    expect(html).toContain('id="reset"');
    expect(html).not.toContain('btn-primary');
    expect(html).not.toContain('__dof');
    expect(html).not.toContain('\u2014');
    expect(html).not.toMatch(/<style[\s\S]*?<\/style>/);
    expect(html.includes('<script type="module">')).toBe(false);
    expect(html.includes('<script>')).toBe(false);
    expect(html).not.toMatch(/\sstyle="/);
    const lower = html.toLowerCase();
    for (const phrase of ['satellite communications', 'incident command', 'enterprise operations']) {
      expect(lower, phrase).not.toContain(phrase);
    }
    const sitemap = fs.readFileSync(path.join(distDir, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).not.toContain('/plane-of-focus');
    const photo = fs.readFileSync(path.join(distDir, 'photography/index.html'), 'utf8');
    // Unlinked 2026-12-26: it prints placeholder notes until John supplies the photograph and the words.
    expect(photo).not.toContain('href="/plane-of-focus/"');
    expect(photo).toContain('href="/beyond/"');
  });

  it('grown: ships outside the sitemap, with the study assets and no inline style or script', () => {
    const html = fs.readFileSync(path.join(distDir, 'grown/index.html'), 'utf8');
    expect(html).toContain('>Grown');
    expect(html).toContain('PLACEHOLDER');
    expect((html.match(/PLACEHOLDER/g) || []).length).toBeGreaterThanOrEqual(6);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-describedby="nca-howto"');
    expect(html).toContain('id="nca-howto"');
    expect(html).toContain('https://distill.pub/2020/growing-ca/');
    expect(html).toContain('Mordvintsev, Randazzo, Niklasson and Levin');
    expect(html).toContain('/grown/nca_still.png');
    expect(html).toContain('/grown/nca_og.png');
    expect(html).toContain('With damage');
    expect(html).toContain('Without damage');
    expect(html).toContain('8,320');
    expect(html).not.toContain('btn-primary');
    expect(html).toContain('>Contact<');
    expect(html).not.toContain('\u2014');
    expect(html).not.toMatch(/<style[\s\S]*?<\/style>/);
    expect(html.includes('<script type="module">')).toBe(false);
    expect(html.includes('<script>')).toBe(false);
    expect(html).not.toMatch(/\sstyle="/);
    const lower = html.toLowerCase();
    for (const phrase of ['satellite communications', 'incident command', 'enterprise operations']) {
      expect(lower, phrase).not.toContain(phrase);
    }
    expect(html).not.toContain('href="/grown/"');
    const sitemap = fs.readFileSync(path.join(distDir, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).not.toContain('/grown');
    for (const rel of ['index.html', 'beyond/index.html', 'photography/index.html', 'work/index.html']) {
      const page = fs.readFileSync(path.join(distDir, rel), 'utf8');
      expect(page, rel).not.toContain('href="/grown');
    }
    for (const name of ['nca_bundle.bin', 'nca_bundle_nodamage.bin']) {
      const buf = fs.readFileSync(path.join(distDir, 'grown', name));
      expect(buf.subarray(0, 4).toString('utf8')).toBe('NCA2');
      expect(buf.readUInt16LE(4)).toBe(16);
      expect(buf.readUInt16LE(6)).toBe(128);
      expect(buf.readUInt16LE(8)).toBe(40);
      expect(buf.readUInt16LE(10)).toBe(56);
      expect(buf.readUInt16LE(12)).toBe(400);
      expect(buf.length).toBe(104976);
    }
    expect(fs.statSync(path.join(distDir, 'grown', 'nca_still.png')).size).toBeGreaterThan(1000);
    expect(fs.statSync(path.join(distDir, 'grown', 'nca_og.png')).size).toBeGreaterThan(1000);
    expect(fs.statSync(path.join(distDir, 'grown', 'nca_print.png')).size).toBeGreaterThan(1000);
  });

  it('footer: the inquiry stands beside the verse on every page', () => {
    const beyond = fs.readFileSync(path.join(distDir, 'beyond/index.html'), 'utf8');
    const footIdx = beyond.indexOf('John 15:13');
    expect(footIdx).toBeGreaterThan(-1);
    expect(beyond.slice(footIdx - 2000).includes('data-gpill')).toBe(true);
  });
});


// Owner ruling 2026-11-14: prints are not for sale ("I do not have the infra
// to make that happen"). Lives in this file so it runs after the build above
// (a separate file raced the rebuild in CI and read an empty dist).
const BANNED = [
  /Inquire about this print/i,
  /Browse all prints/i,
  /prints are sold/i,
];

function htmlFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...htmlFiles(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

describe('no print-sale offer while prints are not for sale', () => {
  it('no built page or llms.txt offers prints', () => {
    const files = [...htmlFiles(distDir), path.join(distDir, 'llms.txt')];
    expect(files.length).toBeGreaterThan(50);
    const hits: string[] = [];
    for (const file of files) {
      const rel = path.relative(distDir, file);
      // Draft labs stay out of scope; they are gated and noindex.
      if (/^(glass-lab|about-lab)\//.test(rel)) continue;
      const body = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
      for (const re of BANNED) if (re.test(body)) hits.push(`${rel}: ${re}`);
    }
    expect(hits, hits.slice(0, 10).join('\n')).toEqual([]);
  });
});

// Enforcement-gates case study (2026-11-17). Public data only; the page's
// numbers come from src/data/enforcement-sample.json written by
// scripts/enforcement/train.py. These locks keep the page honest: the
// published counts must match the data file, and no employer, platform or
// internal term may appear on it.
describe('enforcement-gates case study', () => {
  const html = () => fs.readFileSync(path.join(distDir, 'work', 'enforcement-gates', 'index.html'), 'utf8');
  const sample = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'enforcement-sample.json'), 'utf8'));

  it('is linked from Work and built from the data file', () => {
    const work = fs.readFileSync(path.join(distDir, 'work', 'index.html'), 'utf8');
    expect(work).toContain('href="/work/enforcement-gates/"');
    const page = html();
    const t = sample.test;
    expect(page).toContain(`${t.auto_tp} of ${t.auto_tp + t.auto_fp} were`);
    expect(sample.points.length).toBe(sample.meta.split.test);
    expect(sample.meta.messages_unique).toBeLessThan(sample.meta.messages_raw);
    expect(page).toContain('viewBox="0 0 640 205"');
    expect(page).toContain('data-nudge="auto"');
    expect(page).toContain('Wrongly removed');
    expect(page).not.toMatch(/\sstyle="/);
  });

  it('Work shows the six findings and the coursework, drawn and named, with no image cards', () => {
    const work = fs.readFileSync(path.join(distDir, 'work/index.html'), 'utf8');
    const rows = work.match(/<a class="exhibit(?: exhibit--wide)?"[\s\S]*?<\/a>/g) || [];
    expect(rows).toHaveLength(8);
    for (const row of rows) {
      expect(row).toContain('fig is-labelled');
      expect(row).toContain('class="fg-label');
      expect(row).toMatch(/<small>[^<]{8,}<\/small>/);
      expect(row).not.toContain('<picture');
      expect(row).not.toMatch(/\sstyle="/);
    }
    const t = sample.test;
    const said = rows[1].replace(/<\/?b\b[^>]*>/g, '');
    expect(said).toContain(`${t.auto_tp} of ${t.auto_tp + t.review_spam + t.allow_spam} spam messages`);
    expect(rows[1]).toContain(`${t.auto_fp} good messages`);
    expect((work.match(/<a class="exhibit"[^>]*href="https:\/\/github\.com/g) || []).length).toBe(2);
  });

  it('tells the scroll story from the data, with a static fallback', () => {
    const page = html();
    // Eight steps, each a real list item, so the story reads without script.
    expect(page.match(/data-story-step/g)?.length).toBe(8);
    expect(page.match(/data-story-tick/g)?.length).toBe(8);
    expect(page).toContain('data-enf-scrolly');
    expect(page).toContain('data-enf-stage');
    // Story numbers come from the sample, not from copy.
    const t = sample.points.filter(([s]: [number, number]) => s >= sample.gates.auto);
    const autoN = t.length;
    const autoFp = t.filter(([, l]: [number, number]) => l === 0).length;
    expect(page).toContain(`data-count="${sample.meta.split.test}"`);
    expect(page).toContain(`data-count="${autoN}"`);
    expect(page).toContain(`data-count="${autoFp}"`);
    // Certification run: one square per decision a 99% claim needs.
    const run = page.match(/<figure class="enf-run"[\s\S]*?<\/figure>/)?.[0] ?? '';
    expect(run.match(/class="enf-run__cell[^"]*"/g)?.length).toBe(381 + 2);
    expect(run).toContain('data-run-n>381<');
    // The story and the gates ship as external modules (CSP: no inline).
    expect(page).not.toMatch(/<script type="module">/);
    expect(page).not.toMatch(/<style[\s>]/);
  });

  it('carries no employer, platform or internal terms and no em dash', () => {
    const page = html();
    for (const term of ['Starlink', 'SpaceX', 'Sprinklr', 'xAI', 'Grok', 'Starshield', 'ITAR']) {
      expect(page, term).not.toContain(term);
    }
    expect(page).not.toContain('—');
    expect(page).not.toMatch(/<style[\s>]/);
    expect(page).not.toMatch(/<script type="module">/);
  });
});

describe('Cohesion pass (owner order 2026-11-24)', () => {
  const read = (p: string) => fs.readFileSync(path.join(distDir, p), 'utf8');
  it('home: identity, one light, the archive, the work, then service (owner ruling 2026-12-26)', () => {
    const home = read('index.html');
    const order = ['>John D. Williams<', '>One light<', '>Every photograph, by its light<', '>Work</h2>', '>In Service<'].map((t) => home.indexOf(t));
    order.forEach((at, i) => expect(at, String(i)).toBeGreaterThan(i ? order[i - 1] : 0));
    // Retired with the ruling: the plates, the room tiles, the social tiles.
    for (const gone of ['>The plates<', '>Inside<', '>Connect<', '>The Work<']) expect(home, gone).not.toContain(gone);
    expect(home).toContain('Global Christian Relief');
    expect(home).toContain('Restoring Faith');
    expect(home).toContain('STCH Ministries');
    expect(home).toContain('St. Jude');
    expect(home).not.toContain('theme-toggle');
    expect(home).not.toContain('Donate');
  });
  it('OLED black is the sole canvas and primary chrome has no display toggle', () => {
    const home = read('index.html');
    const css = fs.readFileSync(path.join(process.cwd(), 'src/styles/global.css'), 'utf8');
    expect(css).toContain('--surface-0: #000000');
    expect(css).toContain('--bg-base: var(--surface-0)');
    expect(css).not.toContain('html[data-theme="black"]');
    expect(home).toContain('content="#000000"');
    expect(home).not.toContain('theme-toggle');
    expect(home).not.toContain('/js/theme.js');
    expect(fs.existsSync(path.join(process.cwd(), 'public/js/theme.js'))).toBe(false);
  });
  it('sky: the midday-blue frames left the gallery and their URLs 301', () => {
    const gallery = read('photography/index.html');
    const gone = ['dscf0088', 'dscf0056', 'dscf0060', 'dscf1275', 'dscf0090', 'dscf0091', 'dscf0082', 'dscf0086', 'dscf0069', 'dscf0936', '7r52355', '7r52352', 'img-7029-hdr-enhanced'];
    const redirects = fs.readFileSync(path.join(process.cwd(), 'public/_redirects'), 'utf8');
    for (const f of gone) {
      expect(gallery, f).not.toContain(`/photography/${f}/`);
      expect(fs.existsSync(path.join(distDir, 'photography', f)), f).toBe(false);
      expect(redirects, f).toContain(`/photography/${f}/ /photography/ 301`);
    }
  });
  it('photo pages: settings print once, under names a person would say', () => {
    const page = read('photography/7r52326/index.html');
    expect(page).not.toContain('ILCE-7RM5');
    expect(page).toContain('Sony α7R V');
    expect(page).toContain('Sigma 24-70mm F2.8 DG DN Art');
    expect(page).not.toContain('| Art 019');
  });
  it('404: stands in a photograph like every other room', () => {
    const nf = read('404.html');
    expect(nf).toContain('/images/photography/hero/dsc-0329.webp');
    expect(nf).toContain('This page does not exist.');
  });
});

describe('Verification gate case study (2026-11-24)', () => {
  const html = () => fs.readFileSync(path.join(distDir, 'work/verification-gate/index.html'), 'utf8');
  it('rides the case-study grammar and states its limits', () => {
    const page = html();
    expect(page).toMatch(/<h1[^>]*>Adversarial Verification for AI Claims<\/h1>/);
    expect(page).toContain('class="enf-meta"');
    expect(page).toContain('It makes no claim about how often the gate has blocked');
    expect(page).toContain('never rerun until it passes');
    expect((page.match(/<tr>/g) || []).length).toBeGreaterThanOrEqual(7);
  });
  it('voice and OPSEC: no em dash, no employer or product names', () => {
    const page = html();
    expect(page).not.toContain('—');
    for (const banned of ['SpaceX', 'Starlink', 'Starshield', 'Sprinklr', 'ITAR']) expect(page, banned).not.toContain(banned);
  });
});

describe('No orphaned pages (owner ruling 2026-12-13)', () => {
  // Every indexable page the build emits must be reachable by following
  // links from the home page. Exempt: noindex pages (gated drafts, 404) and
  // redirect stubs. HELD lists a page kept unlinked on purpose, with the
  // reason; an entry here is a decision waiting on John, not a pass.
  const HELD: Record<string, string> = {
    '/grown/': 'placeholder copy; unlinking is locked until the copy is final',
    '/plane-of-focus/': 'placeholder photograph and copy; linked from Photography again when John supplies both',
  };
  it('every indexable page is reachable from /', () => {
    const pages = new Map<string, string>();
    const walk = (dir: string): void => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.name.endsWith('.html')) {
          const rel = '/' + path.relative(distDir, full).split(path.sep).join('/');
          pages.set(rel.endsWith('index.html') ? rel.slice(0, -'index.html'.length) : rel, full);
        }
      }
    };
    walk(distDir);
    const linksOf = (file: string): string[] => {
      const html = fs.readFileSync(file, 'utf8');
      return [...html.matchAll(/href="([^"#?]*)/g)]
        .map((m) => m[1].replace(/^https:\/\/thejohndwilliams\.com/, ''))
        .filter((h) => h.startsWith('/') && !h.startsWith('//'))
        .map((h) => (h.endsWith('/') || h.split('/').pop()!.includes('.') ? h : `${h}/`));
    };
    const seen = new Set(['/']);
    const queue = ['/'];
    while (queue.length) {
      const file = pages.get(queue.pop()!);
      if (!file) continue;
      for (const l of linksOf(file)) if (pages.has(l) && !seen.has(l)) { seen.add(l); queue.push(l); }
    }
    const orphans: string[] = [];
    for (const [url, file] of pages) {
      if (seen.has(url) || url in HELD) continue;
      const html = fs.readFileSync(file, 'utf8');
      if (/http-equiv="refresh"/.test(html) || /name="robots"[^>]*noindex/.test(html)) continue;
      orphans.push(url);
    }
    expect(orphans).toEqual([]);
    expect(seen.has('/work/figure-proof/')).toBe(true);
    expect(seen.has('/links/')).toBe(true);
  });
});

describe('Words keep their spaces (2026-12-26)', () => {
  // The HTML compressor drops the line break between a word and a link on the
  // next line. Privacy went out reading "seeUse and creditfor exact terms".
  it('no link or code term is glued to the word beside it', () => {
    const glued: string[] = [];
    const walk = (dir: string): void => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.name.endsWith('.html')) {
          const html = fs.readFileSync(full, 'utf8').replace(/<(script|svg|style)\b[\s\S]*?<\/\1>/g, '');
          for (const m of html.matchAll(/[a-z,;:]<(?:a|code)\b[^>]*>[^<]{1,40}|<\/(?:a|code)>[A-Za-z(][^<]{0,20}/g)) glued.push(`${path.relative(distDir, full)}: ${m[0].replace(/<[^>]*>/g, '|')}`);
        }
      }
    };
    walk(distDir);
    expect(glued).toEqual([]);
  });
});

describe('Measured Light study (2026-12-16)', () => {
  const html = () => fs.readFileSync(path.join(distDir, 'measured-light/index.html'), 'utf8');
  it('carries the instrument, the band and numbers computed from zones.json', () => {
    const page = html();
    expect(page).toMatch(/<h1[^>]*>Measured Light<\/h1>/);
    expect(page).toContain('data-ml-canvas');
    expect(page).toContain('/images/measured-light/band-6.webp');
    expect((page.match(/class="ml-step"/g) || []).length).toBe(11);
    expect(page).toMatch(new RegExp(`\\d+ of ${totalImages}</dd>`));
    expect(page).toContain('class="ml-ledger"');
    expect(page).not.toContain('ml-facts');
    expect(fs.existsSync(path.join(distDir, 'images/measured-light/band-6.avif'))).toBe(true);
  });
  it('voice: no em dash, no placeholder copy', () => {
    const page = html();
    expect(page).not.toContain('\u2014');
    expect(page).not.toMatch(/placeholder/i);
  });
  it('every print page carries its own measured light, linked to the instrument', () => {
    const page = fs.readFileSync(path.join(distDir, 'photography/img-6552/index.html'), 'utf8');
    expect(page).toContain('class="mlp-bar"');
    expect(page).toContain('href="/measured-light/?p=img-6552#instrument"');
    // Its place in the archive is drawn, not counted out in words as well.
    expect(page).toContain('class="mlp-');
    expect(page).not.toMatch(/Number \d+ of \d+ in the archive/);
  });
  it('the split band and the zone ranges ship; print pages carry shadow and light colours', () => {
    const page = html();
    expect(page).toContain('/images/measured-light/split-6.webp');
    expect(page).toContain('data-kind="split"');
    expect(page).toContain('data-zones="1,2,3"');
    expect(page).toContain('Lineage, stated plainly');
    const print = fs.readFileSync(path.join(distDir, 'photography/img-6552/index.html'), 'utf8');
    expect(print).toContain('class="mlp-split"');
  });
  it('the light map and the spot meter ship', () => {
    const page = html();
    expect(page).toContain('/images/measured-light/lightmap-6.webp');
    expect(page).toContain('data-ml-reticle');
    expect(page).toContain('data-ml-archive');
    expect(fs.existsSync(path.join(distDir, 'images/measured-light/lightmap-6.avif'))).toBe(true);
  });
  it('is findable: one line on the home page and a name of its own on Beyond', () => {
    expect(fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')).toContain('href="/measured-light/"');
    const beyond = fs.readFileSync(path.join(distDir, 'beyond/index.html'), 'utf8');
    expect(beyond).toMatch(/<li class="way" id="light"[^>]*>\s*<a class="way__link" href="\/measured-light\/"/);
  });
  it('is reachable from Beyond and Home, and listed in the sitemap', () => {
    expect(fs.readFileSync(path.join(distDir, 'beyond/index.html'), 'utf8')).toContain('href="/measured-light/"');
    expect(fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')).toContain('href="/measured-light/"');
    const sitemap = fs.readdirSync(distDir).filter((f) => f.startsWith('sitemap') && f.endsWith('.xml')).map((f) => fs.readFileSync(path.join(distDir, f), 'utf8')).join('');
    expect(sitemap).toContain('/measured-light/');
  });
});

describe('Figure proof case study (2026-12-12)', () => {
  const html = () => fs.readFileSync(path.join(distDir, 'work/figure-proof/index.html'), 'utf8');
  it('rides the case-study grammar, refuses the incomplete change and states its limits', () => {
    const page = html();
    expect(page).toMatch(/<h1[^>]*>Figures That Carry Their Proof<\/h1>/);
    expect(page).toContain('class="enf-meta"');
    expect(page).toContain('at least 5,000');
    expect(page).toContain('Change not computed');
    expect(page).toContain('report it as a fit, not as evidence');
    expect(page).toContain('data-fp-console');
    expect(page).toContain('data-fp-canvas');
    expect(page).toContain('/work/agent-governance/');
  });
  it('voice and OPSEC: no em dash, no employer or product names, synthetic data stated', () => {
    const page = html();
    expect(page).not.toContain('\u2014');
    for (const banned of ['SpaceX', 'Starlink', 'Starshield', 'Sprinklr', 'ITAR', 'Enterprise operations']) expect(page, banned).not.toContain(banned);
    expect(page).toContain('Synthetic only');
  });
  it('the Work page lists it', () => {
    const work = fs.readFileSync(path.join(distDir, 'work/index.html'), 'utf8');
    expect(work).toContain('href="/work/figure-proof/"');
  });
});

describe('iPhone Duo (2026-11-24)', () => {
  const css = () => {
    const dir = path.join(distDir, '_assets');
    return fs.readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  };
  it('heroes keep their lockup clear of the header on short screens', () => {
    expect(css()).toMatch(/\[data-hero-under\]\{padding-top:calc\(var\(--header-h\) \+ 1\.333rem\)\}/);
  });
  it('lockups take the side safe-area inset as a floor', () => {
    const all = css();
    expect(all).toContain('[class].hero-lockup');
    expect(all).toContain('env(safe-area-inset-left)');
  });
});

describe('Case studies say it with figures (owner order 2026-11-24)', () => {
  const read = (p: string) => fs.readFileSync(path.join(distDir, p), 'utf8');
  it('governance: five gated acts, six ranked rules, the loop, the injection catch', () => {
    const page = read('work/agent-governance/index.html');
    expect((page.match(/class="gov-act"/g) || []).length).toBe(5);
    expect((page.match(/class="gov-rung"/g) || []).length).toBe(6);
    expect(page).toContain('class="gov-loop enf-wide"');
    expect(page).toContain('class="gov-inject enf-wide"');
    expect((page.match(/data-gov-anim/g) || []).length).toBe(5);
    // The disclaimer prints once, as the colophon.
    expect((page.match(/Not endorsed by or affiliated with NIST or ISO\./g) || []).length).toBe(1);
  });
  it('enforcement: the rules as cards, the appeal as a picture of who appeals', () => {
    const page = read('work/enforcement-gates/index.html');
    expect((page.match(/class="enf-rule[ "]/g) || []).length).toBe(3);
    expect(page).toContain('data-enf-appeal');
    expect(page).toContain('rounded to whole people');
  });
  it('about: opens on the leaf, then his portrait, then John at the garden door, with the elemental sequence', () => {
    const about = read('about/index.html');
    const at = ['hero/7r50997.webp', 'gallery/john-portrait-bw.webp', 'gallery/dscf0850.webp'].map((f) => about.indexOf(f));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(about).toMatch(/>More<|More<span/);
    expect(about).toMatch(/class="about-caption">Light</);
    for (const e of ['Earth', 'Water']) expect(about).toContain(`about-caption">${e}<`);
  });
});

describe('Work serves a hiring conversation (owner order 2026-11-24)', () => {
  const read = (p: string) => fs.readFileSync(path.join(distDir, p), 'utf8');
  it('every skill is said under the work that shows it', () => {
    const page = read('work/index.html');
    expect((page.match(/class="exhibit__shows"/g) || []).length).toBe(8);
    for (const skill of ['Enforcement thresholds, review bands and appeals', 'Quality sampling sized to the claim', 'Verifying AI-generated work against raw evidence', 'Binding every figure on a live dashboard to its source', 'Human oversight and approval controls for AI agents', 'Customer-signal intelligence', 'Risk assessment to NIST SP 800-30', 'NIST SP 800-53 High', 'Python, SQL, Power BI']) expect(page).toContain(skill);
    expect(page).toContain('id="record"');
  });
  it('Work prints as words on white, with the record open', () => {
    const dir = path.join(distDir, '_assets');
    const all = fs.readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    expect(all).toMatch(/@media print\{@page\{size:letter/);
    expect(all).toMatch(/@media print\{[\s\S]*\.xp-item__line/);
  });
});

describe('Every image declares its size (2026-12-29)', () => {
  it('so nothing on a page moves when a picture arrives', () => {
    const bare = fs.readdirSync(distDir, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.html') && !/lab/.test(f))
      .flatMap((f) => (fs.readFileSync(path.join(distDir, f), 'utf8').match(/<img\b[^>]*>/g) || [])
        .filter((t) => /src="\/images/.test(t) && !(/\bwidth=/.test(t) && /\bheight=/.test(t))).map((t) => `${f}: ${t.slice(0, 90)}`));
    expect(bare).toEqual([]);
  });
});

describe('Contrast holds in every state (2026-11-24)', () => {
  it('Work timeline years brighten as the line passes; they never fade below AA', () => {
    const dir = path.join(distDir, '_assets');
    const all = fs.readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    const rule = all.match(/\.xp-ribbon__year\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('color-mix(');
    expect(rule).not.toMatch(/opacity:clamp\(0?\.2/);
  });
});

describe('Every photograph has a note (owner 2026-11-24)', () => {
  it('each photo page prints an observational note, no em dashes', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/data/photography.ts'), 'utf8');
    const rows = src.match(/\{ file: '[^']+'[^\n]*\}/g) || [];
    expect(rows.length).toBeGreaterThan(80);
    for (const r of rows) expect(r, r.slice(0, 40)).toMatch(/note: '/);
    expect(src).not.toMatch(/note: '[^']*—/);
  });

  it('every photograph is captioned plainly (owner 2026-12-28)', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/data/photography.ts'), 'utf8');
    const purple = /\b(lone|solitary|luminous|ember|adrift|drift\w*|breath\w*|bleed\w*|smolder\w*|bruised|swallowed|emerg\w*|thinning|suspended|glowing|raining|reduced|becomes?|against|darkness|dissolv\w*|climbs?|holds?)\b/i;
    const titles: string[] = [];
    for (const row of src.split('\n').filter((l) => /^\s*\{ file: '/.test(l))) {
      const title = row.match(/alt: '((?:[^'\\]|\\.)*)'/)?.[1] ?? '';
      const note = row.match(/note: '((?:[^'\\]|\\.)*)'/)?.[1] ?? '';
      expect(title.length, row.slice(0, 40)).toBeGreaterThan(0);
      expect(title.split(' ').length, title).toBeLessThanOrEqual(5);
      expect(`${title} ${note}`, title).not.toMatch(purple);
      expect(note.split(/\s+/).length, title).toBeLessThanOrEqual(24);
      if (!titles.includes(title)) titles.push(title);
    }
    expect(titles.length).toBeGreaterThan(80);
  });
});

describe('Use and credit (2026-11-26, owner ruling)', () => {
  // John: photographs all rights reserved; writing, case studies and figures
  // CC BY 4.0; site code MIT. Change only on his word.
  const read = (p: string) => fs.readFileSync(path.join(distDir, p), 'utf8');
  const CC = 'https://creativecommons.org/licenses/by/4.0/';
  it('publishes the three terms and links them from every footer', () => {
    const page = read('use-and-credit/index.html');
    expect(page).toContain('id="photographs"');
    expect(page).toContain('all rights reserved');
    expect(page).toContain('id="writing"');
    expect(page).toContain(CC);
    expect(page).toContain('John D. Williams, thejohndwilliams.com');
    expect(page).toContain('id="code"');
    expect(page).toContain('MIT');
    expect(page).not.toContain('\u2014');
    for (const p of ['index.html', 'work/index.html', 'photography/index.html', 'about/index.html']) {
      expect(read(p), p).toContain('href="/use-and-credit/"');
    }
  });
  it('case studies carry CC BY in the page and in their structured data', () => {
    for (const slug of ['enforcement-gates', 'agent-governance', 'verification-gate', 'signal-triage', 'figure-proof']) {
      const page = read(`work/${slug}/index.html`);
      expect(page, slug).toContain('class="enf-license"');
      expect(page, slug).toContain(`"license":"${CC}"`);
    }
  });
  it('photographs point search engines at the licensing page, not the gallery', () => {
    const photo = read('photography/dscf0331/index.html');
    expect(photo).toContain('"license":"https://thejohndwilliams.com/use-and-credit/#photographs"');
    expect(photo).toContain('"acquireLicensePage":"https://thejohndwilliams.com/use-and-credit/#photographs"');
  });
  it('the repository code is MIT; LICENSE-CONTENT scopes it to code only', () => {
    // LICENSE stays the bare MIT text so GitHub recognizes it.
    const lic = fs.readFileSync(path.join(distDir, '..', 'LICENSE'), 'utf8');
    expect(lic).toMatch(/^MIT License\n\nCopyright \(c\) 2026 John D\. Williams/);
    const content = fs.readFileSync(path.join(distDir, '..', 'LICENSE-CONTENT.md'), 'utf8');
    expect(content).toContain('all rights reserved');
    expect(content).toContain(CC);
  });
});

describe('Public-Signal Triage case study (2026-11-24)', () => {
  const read = (p: string) => fs.readFileSync(path.join(distDir, p), 'utf8');
  it('ships in the case-study grammar and stays OPSEC-clean', () => {
    const work = read('work/index.html');
    expect(work).toContain('href="/work/signal-triage/"');
    const page = read('work/signal-triage/index.html');
    expect(page).toMatch(/<h1[^>]*>Public-Signal Triage and Outage Detection<\/h1>/);
    expect(page).toContain('Moderate confidence');
    expect(page).toContain('"@type":"TechArticle"');
    expect(page).not.toContain('—');
    expect(page).not.toMatch(/<style[\s>]/);
    expect(page).not.toMatch(/<script type="module">/);
    for (const banned of ['SpaceX', 'Starlink', 'Starshield', 'Sprinklr', 'ITAR']) {
      expect(page, banned).not.toContain(banned);
    }
    expect(fs.existsSync(path.join(distDir, 'work', 'signal-intelligence'))).toBe(false);
  });

  it('states what a live build does, not what the benchmark simulates (2026-11-25 accuracy fixes)', () => {
    // The research program's review: (1) NEAR/6 read as a shippable clause, but a
    // public post-search API has no word-distance operator; (2) the gate read as
    // auto-shipping, but a person approves every live query change; (3) the burst
    // rule read as a production threshold. All three stay as the synthetic design.
    const page = read('work/signal-triage/index.html');
    expect(page).toContain('data-sig-near-note');
    expect(page).toContain('simulated NEAR/6');
    expect(page).toContain('no word distance');
    expect(page).toContain('Clearing the gate is not shipping');
    expect(page).toContain('a person approving a dated version');
    expect(page).toContain('the design under test rather than any live threshold');
    expect(page).not.toContain('Query ships');
  });

  it('the expansion keeps its figures honest and its sources generic (2026-11-25, owner approved to publish)', () => {
    const page = read('work/signal-triage/index.html');
    for (const h of ['Proximity without a NEAR operator', 'A person approves every change', 'Before the brief goes out', 'First-person reports of distress']) {
      expect(page, h).toContain(h);
    }
    expect(page).toContain('Keeps 2 of 2 witness reports and 0 of 4 noise posts.');
    expect(page).toContain('Illustrative version record');
    expect(page).toContain('Illustrative scenarios');
    // No vendor, no platform, no live query surface on a public page.
    for (const banned of ['Sprinklr']) {
      expect(page, banned).not.toContain(banned);
    }
    expect(page.match(/<li class="enf-req[^"]*"|<span class="enf-req__n">/g)?.length).toBe(8);
  });
  it('security.txt and the résumé cache rule ship', () => {
    const sec = read('.well-known/security.txt');
    expect(sec).toContain('Contact: mailto:jndwcreative@gmail.com');
    expect(sec).toContain('Expires: ');
    const headers = fs.readFileSync(path.join(process.cwd(), 'public/_headers'), 'utf8');
    expect(headers).toContain('/files/*');
  });
});

describe('Web performance pass (2026-11-25)', () => {
  const read = (p: string) => fs.readFileSync(path.join(distDir, p), 'utf8');
  it('every photograph ships a mid tier and srcsets offer it between thumb and gallery', () => {
    const dims = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/photo-dimensions.json'), 'utf8')) as Record<string, Record<string, { w: number }>>;
    for (const [stem, row] of Object.entries(dims)) {
      if (!row.hero) continue;
      expect(row.mid, stem).toBeTruthy();
      expect(row.mid!.w, stem).toBeLessThanOrEqual(800);
      expect(fs.existsSync(path.join(distDir, 'images/photography/mid', `${stem}.avif`)), stem).toBe(true);
    }
    expect(read('photography/index.html')).toContain('/images/photography/mid/');
  });
  it('Links is names beside one photograph', () => {
    const links = read('links/index.html');
    expect(links).not.toContain('/images/linkedin-hero.webp');
    const main = links.slice(links.indexOf('<main'), links.indexOf('</main>'));
    expect((main.match(/type="image\/avif"/g) || []).length).toBe(1);
    expect((main.match(/class="links-row"/g) || []).length).toBe(8);
  });
  it('emits valid OPSEC-clean /rss.xml covering all five case studies', () => {
    const rssPath = path.join(distDir, 'rss.xml');
    expect(fs.existsSync(rssPath)).toBe(true);
    const xml = fs.readFileSync(rssPath, 'utf8');
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain('CC BY 4.0');
    expect(xml).not.toContain('—');
    for (const slug of ['enforcement-gates', 'verification-gate', 'agent-governance', 'signal-triage', 'figure-proof']) {
      expect(xml, slug).toContain(`https://thejohndwilliams.com/work/${slug}/`);
    }
  });
  it('the appeal stages stay readable before the scroll reaches them', () => {
    const css = fs.readFileSync(path.join(process.cwd(), 'src/styles/enforcement-story.css'), 'utf8');
    expect(css).toContain('opacity: calc(0.78 + 0.22 * var(--fp, 1));');
  });
});

describe('Portrait photos on phones (2026-11-25)', () => {
  it('every portrait photograph ships a 1000 px tall tier, offered in its srcset', () => {
    const dims = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/photo-dimensions.json'), 'utf8')) as Record<string, Record<string, { w: number; h: number }>>;
    for (const [stem, row] of Object.entries(dims)) {
      if (!row.hero || row.hero.h <= row.hero.w || row.hero.w <= 1050) continue;
      expect(row.tall?.w, stem).toBe(1000);
    }
    const page = fs.readFileSync(path.join(distDir, 'photography/dscf0331/index.html'), 'utf8');
    expect(page).toContain('/images/photography/tall/dscf0331.avif 1000w');
  });
  it('image sizes never use svh: the preload scanner drops it and fetches the photo twice', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/utils/photo-src.ts'), 'utf8');
    expect(src).not.toMatch(/return `[^`]*svh/);
    const page = fs.readFileSync(path.join(distDir, 'photography/dscf0331/index.html'), 'utf8');
    const pre = page.match(/<link rel="preload"[^>]*imagesizes="([^"]*)"/)?.[1] ?? '';
    const pic = page.match(/<source type="image\/avif"[^>]*sizes="([^"]*)"/)?.[1] ?? '';
    expect(pre).not.toContain('svh');
    expect(pre).toBe(pic);
  });
});
