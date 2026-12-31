// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { auditSite, ANSWER_CRAWLERS } from '../scripts/seo-audit.mjs';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');

const ROBOTS = `# fixture
User-agent: PerplexityBot
Disallow: /

User-agent: *
Allow: /
`;

function pageHtml({
  title = 'Fixture page | John D. Williams',
  description = 'A fixture page used to prove the offline SEO audit catches one broken rule at a time.',
  canonical = 'https://thejohndwilliams.com/',
  h1 = 'Fixture',
  extraH1 = '',
  robots = '',
  jsonLd = '{"@type":"WebPage"}',
  body = '<p>Enough words for a fixture page that still stays short by design for the audit harness.</p>',
  links = '<a href="/about/">About</a>',
}: {
  title?: string;
  description?: string;
  canonical?: string | null;
  h1?: string;
  extraH1?: string;
  robots?: string;
  jsonLd?: string | null;
  body?: string;
  links?: string;
} = {}) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  ${description === '' ? '' : `<meta name="description" content="${description}" />`}
  ${canonical === null ? '' : `<link rel="canonical" href="${canonical}" />`}
  ${robots ? `<meta name="robots" content="${robots}" />` : ''}
  ${jsonLd === null ? '' : `<script type="application/ld+json">${jsonLd}</script>`}
</head>
<body>
  <h1>${h1}</h1>
  ${extraH1}
  ${body}
  ${links}
</body>
</html>`;
}

function writeSite(dir: string, mutate?: (site: {
  pages: Record<string, string>;
  sitemap: string[];
  robots: string;
  redirects: string;
}) => void) {
  const pages: Record<string, string> = {
    'index.html': pageHtml({
      title: 'Home fixture | John D. Williams',
      description: 'Home fixture description written long enough to sit inside the usual snippet range for search.',
      canonical: 'https://thejohndwilliams.com/',
      links: '<a href="/about/">About</a> <a href="/gone/">Gone</a>',
    }),
    'about/index.html': pageHtml({
      title: 'About fixture | John D. Williams',
      description: 'About fixture description written long enough to sit inside the usual snippet range for search.',
      canonical: 'https://thejohndwilliams.com/about/',
      h1: 'About',
      links: '<a href="/">Home</a>',
    }),
  };
  const site = {
    pages,
    sitemap: [
      'https://thejohndwilliams.com/',
      'https://thejohndwilliams.com/about/',
    ],
    robots: ROBOTS,
    redirects: '/gone/ /about/ 301\n',
  };
  mutate?.(site);
  mkdirSync(join(dir, 'about'), { recursive: true });
  for (const [rel, html] of Object.entries(site.pages)) {
    mkdirSync(join(dir, rel, '..'), { recursive: true });
    writeFileSync(join(dir, rel), html);
  }
  writeFileSync(join(dir, 'robots.txt'), site.robots);
  writeFileSync(join(dir, '_redirects'), site.redirects);
  const urls = site.sitemap.map((u) => `  <url><loc>${u}</loc></url>`).join('\n');
  writeFileSync(join(dir, 'sitemap-0.xml'), `<?xml version="1.0"?><urlset>\n${urls}\n</urlset>\n`);
  writeFileSync(join(dir, 'sitemap-index.xml'), `<?xml version="1.0"?><sitemapindex><sitemap><loc>https://thejohndwilliams.com/sitemap-0.xml</loc></sitemap></sitemapindex>\n`);
}

function withFixture(mutate?: Parameters<typeof writeSite>[1]) {
  const dir = mkdtempSync(join(tmpdir(), 'seo-audit-'));
  writeSite(dir, mutate);
  return dir;
}

function codes(result: ReturnType<typeof auditSite>, kind: 'errors' | 'warnings' | 'info' = 'errors') {
  return result[kind].map((row) => row.code);
}

describe('offline SEO audit fixtures', () => {
  it('passes a small valid site, including a redirect that resolves', () => {
    const dir = withFixture();
    try {
      const result = auditSite(dir);
      expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a sitemap URL with no built file', () => {
    const dir = withFixture((site) => {
      site.sitemap.push('https://thejohndwilliams.com/missing/');
    });
    try {
      expect(codes(auditSite(dir))).toContain('sitemap-missing-file');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a missing title', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({ title: '', canonical: 'https://thejohndwilliams.com/' });
    });
    try {
      expect(codes(auditSite(dir))).toContain('missing-title');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a duplicate title', () => {
    const dir = withFixture((site) => {
      site.pages['about/index.html'] = pageHtml({
        title: 'Home fixture | John D. Williams',
        description: 'About fixture description written long enough to sit inside the usual snippet range for search.',
        canonical: 'https://thejohndwilliams.com/about/',
        links: '<a href="/">Home</a>',
      });
    });
    try {
      expect(codes(auditSite(dir))).toContain('duplicate-title');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a missing description', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({ description: '', canonical: 'https://thejohndwilliams.com/' });
    });
    try {
      expect(codes(auditSite(dir))).toContain('missing-description');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a duplicate description', () => {
    const dir = withFixture((site) => {
      const shared = 'Shared fixture description written long enough to sit inside the usual snippet range.';
      site.pages['index.html'] = pageHtml({
        title: 'Home fixture | John D. Williams',
        description: shared,
        canonical: 'https://thejohndwilliams.com/',
      });
      site.pages['about/index.html'] = pageHtml({
        title: 'About fixture | John D. Williams',
        description: shared,
        canonical: 'https://thejohndwilliams.com/about/',
        links: '<a href="/">Home</a>',
      });
    });
    try {
      expect(codes(auditSite(dir))).toContain('duplicate-description');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a missing H1', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({ h1: '', canonical: 'https://thejohndwilliams.com/' }).replace('<h1></h1>', '');
    });
    try {
      expect(codes(auditSite(dir))).toContain('missing-h1');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches more than one H1', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({ extraH1: '<h1>Second</h1>', canonical: 'https://thejohndwilliams.com/' });
    });
    try {
      expect(codes(auditSite(dir))).toContain('multiple-h1');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a missing canonical on an indexable page', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({ canonical: null });
    });
    try {
      expect(codes(auditSite(dir))).toContain('missing-canonical');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a relative canonical', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({ canonical: '/' });
    });
    try {
      expect(codes(auditSite(dir))).toContain('relative-canonical');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a canonical that points at another URL', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({ canonical: 'https://thejohndwilliams.com/about/' });
    });
    try {
      expect(codes(auditSite(dir))).toContain('canonical-mismatch');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a noindex page listed in the sitemap', () => {
    const dir = withFixture((site) => {
      site.pages['about/index.html'] = pageHtml({
        title: 'About fixture | John D. Williams',
        description: 'About fixture description written long enough to sit inside the usual snippet range for search.',
        canonical: 'https://thejohndwilliams.com/about/',
        robots: 'noindex, nofollow',
        links: '<a href="/">Home</a>',
      });
    });
    try {
      expect(codes(auditSite(dir))).toContain('noindex-in-sitemap');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches an indexable linked page missing from the sitemap', () => {
    const dir = withFixture((site) => {
      site.pages['held/index.html'] = pageHtml({
        title: 'Held fixture | John D. Williams',
        description: 'Held fixture description written long enough to sit inside the usual snippet range for search.',
        canonical: 'https://thejohndwilliams.com/held/',
        h1: 'Held',
        links: '<a href="/">Home</a>',
      });
      site.pages['index.html'] = pageHtml({
        title: 'Home fixture | John D. Williams',
        description: 'Home fixture description written long enough to sit inside the usual snippet range for search.',
        canonical: 'https://thejohndwilliams.com/',
        links: '<a href="/about/">About</a> <a href="/held/">Held</a>',
      });
    });
    try {
      expect(codes(auditSite(dir))).toContain('linked-missing-sitemap');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a broken internal link', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({
        title: 'Home fixture | John D. Williams',
        description: 'Home fixture description written long enough to sit inside the usual snippet range for search.',
        canonical: 'https://thejohndwilliams.com/',
        links: '<a href="/about/">About</a> <a href="/no-such-page/">Missing</a>',
      });
    });
    try {
      expect(codes(auditSite(dir))).toContain('broken-internal-link');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches JSON-LD that does not parse', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({ jsonLd: '{not json', canonical: 'https://thejohndwilliams.com/' });
    });
    try {
      expect(codes(auditSite(dir))).toContain('jsonld-parse');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a redirect chain in _redirects', () => {
    const dir = withFixture((site) => {
      site.redirects = '/old/ /mid/ 301\n/mid/ /about/ 301\n';
    });
    try {
      expect(codes(auditSite(dir))).toContain('redirect-chain');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches an em-dash in public copy', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({
        canonical: 'https://thejohndwilliams.com/',
        body: '<p>Quiet copy with an em-dash \u2014 here.</p>',
      });
    });
    try {
      expect(codes(auditSite(dir))).toContain('em-dash');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a banned phrase in public copy', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({
        canonical: 'https://thejohndwilliams.com/',
        body: '<p>Notes on incident command stay off this site.</p>',
      });
    });
    try {
      expect(codes(auditSite(dir))).toContain('banned-phrase');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when an answer crawler is blocked, and treats PerplexityBot as info', () => {
    const dir = withFixture((site) => {
      site.robots = `User-agent: Googlebot
Disallow: /

User-agent: PerplexityBot
Disallow: /

User-agent: *
Allow: /
`;
    });
    try {
      const result = auditSite(dir);
      expect(codes(result)).toContain('answer-crawler-blocked');
      expect(result.errors.some((row) => row.detail.includes('PerplexityBot'))).toBe(false);
      expect(result.info.some((row) => row.code === 'perplexitybot' && row.detail.includes('blocked'))).toBe(true);
      for (const agent of ANSWER_CRAWLERS) {
        expect(result.info.some((row) => row.detail.startsWith(agent))).toBe(true);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('warns on title length, description length, and thin content without failing', () => {
    const dir = withFixture((site) => {
      site.pages['index.html'] = pageHtml({
        title: 'Hi',
        description: 'Short.',
        canonical: 'https://thejohndwilliams.com/',
        body: '<p>Thin.</p>',
      });
    });
    try {
      const result = auditSite(dir);
      expect(result.errors.filter((row) => row.path === '/' || row.path.startsWith('/index'))).toEqual([]);
      expect(codes(result, 'warnings')).toEqual(expect.arrayContaining(['title-short', 'description-short', 'thin-content']));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('offline SEO audit of the built site', () => {
  beforeAll(() => {
    expect(existsSync(DIST), 'dist/ must exist from the shared build').toBe(true);
  });

  afterAll(() => {
    // dist/ is shared; leave it in place.
  });

  it('reports zero errors on dist/', () => {
    const result = auditSite(DIST);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.info.some((row) => row.code === 'perplexitybot')).toBe(true);
    const sitemap = readFileSync(join(DIST, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).toContain('https://thejohndwilliams.com/beyond/depth/');
    expect(sitemap).not.toContain('https://thejohndwilliams.com/depth/');
  });
});
