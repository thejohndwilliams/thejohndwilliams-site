#!/usr/bin/env node
/**
 * Offline SEO audit of a built static site.
 * Reads dist/ (or a fixture directory). No network. Node builtins only.
 *
 * Errors fail the process. Length ranges and thin content are warnings.
 * PerplexityBot blocked in robots.txt is reported as info.
 *
 * Usage: node scripts/seo-audit.mjs [distDir]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SITE_ORIGIN = 'https://thejohndwilliams.com';
export const BANNED_PHRASES = [
  'satellite communications',
  'incident command',
  'enterprise operations',
];
export const ANSWER_CRAWLERS = [
  'Googlebot',
  'Bingbot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'Claude-User',
  'Perplexity-User',
];
export const TITLE_MIN = 15;
export const TITLE_MAX = 60;
export const DESC_MIN = 70;
export const DESC_MAX = 160;
export const THIN_WORDS = 150;

const SKIP_DIRS = new Set(['_assets', 'images', 'fonts', 'data', 'video']);

function walkFiles(dir, pred, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (SKIP_DIRS.has(name) && dir.endsWith('dist')) continue;
      walkFiles(full, pred, acc);
    } else if (pred(full, name)) {
      acc.push(full);
    }
  }
  return acc;
}

function htmlFiles(distDir) {
  return walkFiles(distDir, (_full, name) => name.endsWith('.html'));
}

export function fileToPath(distDir, file) {
  const rel = relative(distDir, file).split(sep).join('/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'index.html'.length)}`;
  if (rel.endsWith('.html')) return `/${rel}`;
  return `/${rel}`;
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function stripNoise(html) {
  return html
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

function attr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  if (!m) return '';
  return decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
}

function firstTag(html, name) {
  const m = html.match(new RegExp(`<${name}\\b[^>]*>`, 'i'));
  return m ? m[0] : '';
}

function allTags(html, name) {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((m) => m[0]);
}

export function parsePage(html) {
  const live = stripNoise(html);
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';
  let description = '';
  for (const tag of allTags(html, 'meta')) {
    if (attr(tag, 'name').toLowerCase() === 'description') {
      description = attr(tag, 'content').replace(/\s+/g, ' ').trim();
      break;
    }
  }
  let robots = '';
  for (const tag of allTags(html, 'meta')) {
    if (attr(tag, 'name').toLowerCase() === 'robots') {
      robots = attr(tag, 'content').toLowerCase();
      break;
    }
  }
  let canonical = '';
  for (const tag of allTags(html, 'link')) {
    if (attr(tag, 'rel').toLowerCase().split(/\s+/).includes('canonical')) {
      canonical = attr(tag, 'href').trim();
      break;
    }
  }
  const h1s = [...live.matchAll(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi)];
  const jsonLd = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const type = attr(`<script ${m[1]}>`, 'type').toLowerCase();
    if (type.includes('ld+json')) jsonLd.push(m[2]);
  }
  const hrefs = [];
  for (const tag of allTags(html, 'a')) {
    const href = attr(tag, 'href');
    if (href) hrefs.push(href);
  }
  const text = decodeEntities(live.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const words = text ? text.split(' ').filter(Boolean) : [];
  return {
    title,
    description,
    robots,
    noindex: /\bnoindex\b/.test(robots),
    canonical,
    h1Count: h1s.length,
    jsonLd,
    hrefs,
    words: words.length,
    html,
    text,
  };
}

export function parseRedirects(body) {
  const rules = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const from = parts[0];
    const to = parts[1];
    const status = parts[2] || '301';
    rules.push({ from, to, status });
  }
  return rules;
}

function pathOnly(urlOrPath) {
  if (!urlOrPath) return '';
  try {
    if (/^https?:\/\//i.test(urlOrPath)) return new URL(urlOrPath).pathname;
  } catch {
    return urlOrPath;
  }
  return urlOrPath.split('#')[0].split('?')[0];
}

function normalizePath(p) {
  if (!p) return '/';
  let path = pathOnly(p);
  if (!path.startsWith('/')) path = `/${path}`;
  return path;
}

function redirectMap(rules) {
  const map = new Map();
  for (const rule of rules) {
    if (/^https?:\/\//i.test(rule.from)) continue;
    map.set(normalizePath(rule.from), rule);
    const trimmed = normalizePath(rule.from).replace(/\/$/, '') || '/';
    if (!map.has(trimmed)) map.set(trimmed, rule);
    if (trimmed !== '/' && !map.has(`${trimmed}/`)) map.set(`${trimmed}/`, rule);
  }
  return map;
}

export function findRedirectChains(rules) {
  const sources = new Set();
  for (const rule of rules) {
    if (/^https?:\/\//i.test(rule.from)) continue;
    sources.add(normalizePath(rule.from));
    sources.add(normalizePath(rule.from).replace(/\/$/, '') || '/');
  }
  const chains = [];
  for (const rule of rules) {
    if (/^https?:\/\//i.test(rule.to) && !rule.to.startsWith(SITE_ORIGIN)) continue;
    const dest = normalizePath(rule.to);
    const destBare = dest.replace(/\/$/, '') || '/';
    if (sources.has(dest) || sources.has(destBare) || (destBare !== '/' && sources.has(`${destBare}/`))) {
      chains.push(rule);
    }
  }
  return chains;
}

function candidateFiles(distDir, urlPath) {
  const clean = normalizePath(urlPath);
  const rel = clean.replace(/^\//, '');
  const out = [];
  if (clean === '/' || clean === '') {
    out.push(join(distDir, 'index.html'));
    return out;
  }
  out.push(join(distDir, rel));
  if (clean.endsWith('/')) out.push(join(distDir, rel, 'index.html'));
  else {
    out.push(join(distDir, `${rel}.html`));
    out.push(join(distDir, rel, 'index.html'));
  }
  return out;
}

export function resolveBuiltFile(distDir, urlPath) {
  for (const file of candidateFiles(distDir, urlPath)) {
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

function isInternalHref(href) {
  if (!href) return false;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('mailto:') || trimmed.startsWith('tel:') || trimmed.startsWith('javascript:')) {
    return false;
  }
  if (trimmed.startsWith('//')) return false;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).origin === SITE_ORIGIN;
    } catch {
      return false;
    }
  }
  return trimmed.startsWith('/');
}

function hrefToPath(href) {
  if (/^https?:\/\//i.test(href)) {
    const u = new URL(href);
    return u.pathname + u.search;
  }
  return href;
}

export function parseRobots(body) {
  const groups = [];
  let current = null;
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === 'user-agent') {
      if (!current || current.rules.length) {
        current = { agents: [value], rules: [] };
        groups.push(current);
      } else {
        current.agents.push(value);
      }
    } else if (key === 'allow' || key === 'disallow') {
      if (!current) {
        current = { agents: ['*'], rules: [] };
        groups.push(current);
      }
      current.rules.push({ type: key, path: value });
    }
  }
  return groups;
}

function groupForAgent(groups, agent) {
  const needle = agent.toLowerCase();
  const exact = groups.find((g) => g.agents.some((a) => a.toLowerCase() === needle));
  if (exact) return exact;
  return groups.find((g) => g.agents.some((a) => a === '*')) || null;
}

function ruleMatchLength(rulePath, urlPath) {
  if (rulePath === '') return 0;
  if (urlPath === rulePath || urlPath.startsWith(rulePath)) return rulePath.length;
  return -1;
}

export function crawlerAllowed(groups, agent, urlPath = '/') {
  const group = groupForAgent(groups, agent);
  if (!group) return true;
  let best = { type: 'allow', len: -1 };
  for (const rule of group.rules) {
    const len = ruleMatchLength(rule.path, urlPath);
    if (len > best.len) best = { type: rule.type, len };
  }
  if (best.len < 0) return true;
  return best.type !== 'disallow' || best.len === 0 && group.rules.every((r) => r.type !== 'disallow' || r.path !== '/');
}

function allowedForRoot(groups, agent) {
  const group = groupForAgent(groups, agent);
  if (!group) return true;
  let best = { type: 'allow', len: -1 };
  for (const rule of group.rules) {
    if (!rule.path) continue;
    if ('/'.startsWith(rule.path) || rule.path === '/') {
      if (rule.path.length > best.len) best = { type: rule.type, len: rule.path.length };
    }
  }
  if (best.len < 0) return true;
  return best.type === 'allow';
}

function sitemapLocs(xml) {
  return [...xml.matchAll(/<(?:image:)?loc>\s*([^<]+)\s*<\/(?:image:)?loc>/gi)].map((m) => m[1].trim());
}

function pageLocs(xml) {
  return [...xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)].map((m) => m[1].trim());
}

function readSitemapUrls(distDir) {
  const indexPath = join(distDir, 'sitemap-index.xml');
  const single = join(distDir, 'sitemap-0.xml');
  const urls = [];
  const files = [];
  if (existsSync(indexPath)) {
    files.push(indexPath);
    const indexXml = readFileSync(indexPath, 'utf8');
    for (const loc of pageLocs(indexXml)) {
      const path = pathOnly(loc).replace(/^\//, '');
      const file = join(distDir, path);
      if (existsSync(file)) files.push(file);
    }
  } else if (existsSync(single)) {
    files.push(single);
  }
  const pageUrls = [];
  const allLocs = [];
  for (const file of files) {
    if (file.endsWith('sitemap-index.xml')) continue;
    const xml = readFileSync(file, 'utf8');
    pageUrls.push(...pageLocs(xml));
    allLocs.push(...sitemapLocs(xml));
  }
  urls.push(...pageUrls);
  return { pageUrls, allLocs, files };
}

function expectedCanonical(pagePath) {
  if (pagePath === '/') return `${SITE_ORIGIN}/`;
  if (pagePath.endsWith('.html')) return `${SITE_ORIGIN}${pagePath}`;
  return `${SITE_ORIGIN}${pagePath.endsWith('/') ? pagePath : `${pagePath}/`}`;
}

function issue(list, code, path, detail) {
  list.push({ code, path, detail });
}

export function auditSite(distDir) {
  const errors = [];
  const warnings = [];
  const info = [];

  if (!existsSync(distDir)) {
    issue(errors, 'missing-dist', distDir, 'built site directory is missing');
    return { errors, warnings, info };
  }

  const redirectsPath = existsSync(join(distDir, '_redirects'))
    ? join(distDir, '_redirects')
    : join(distDir, '..', 'public', '_redirects');
  const robotsPath = existsSync(join(distDir, 'robots.txt'))
    ? join(distDir, 'robots.txt')
    : join(distDir, '..', 'public', 'robots.txt');

  const redirects = existsSync(redirectsPath) ? parseRedirects(readFileSync(redirectsPath, 'utf8')) : [];
  const redirs = redirectMap(redirects);
  for (const chain of findRedirectChains(redirects)) {
    issue(errors, 'redirect-chain', chain.from, `${chain.from} -> ${chain.to} continues to another redirect`);
  }

  const robotsBody = existsSync(robotsPath) ? readFileSync(robotsPath, 'utf8') : '';
  if (!robotsBody) issue(errors, 'missing-robots', '/robots.txt', 'robots.txt is missing');
  const groups = parseRobots(robotsBody);
  for (const agent of ANSWER_CRAWLERS) {
    const allowed = allowedForRoot(groups, agent);
    info.push({
      code: 'answer-crawler',
      path: '/robots.txt',
      detail: `${agent} is ${allowed ? 'allowed' : 'blocked'}`,
    });
    if (!allowed) issue(errors, 'answer-crawler-blocked', '/robots.txt', `${agent} is blocked`);
  }
  const perplexityBot = allowedForRoot(groups, 'PerplexityBot');
  info.push({
    code: 'perplexitybot',
    path: '/robots.txt',
    detail: `PerplexityBot is ${perplexityBot ? 'allowed' : 'blocked'} (blocked on purpose)`,
  });

  const pages = htmlFiles(distDir).map((file) => {
    const html = readFileSync(file, 'utf8');
    return { file, path: fileToPath(distDir, file), parsed: parsePage(html) };
  });

  const titles = new Map();
  const descriptions = new Map();
  const byPath = new Map(pages.map((p) => [p.path, p]));

  for (const page of pages) {
    const { parsed, path } = page;
    if (!parsed.title) issue(errors, 'missing-title', path, 'title is missing');
    else {
      const key = parsed.title;
      if (!titles.has(key)) titles.set(key, []);
      titles.get(key).push(path);
      if (parsed.title.length < TITLE_MIN || parsed.title.length > TITLE_MAX) {
        warnings.push({
          code: parsed.title.length < TITLE_MIN ? 'title-short' : 'title-long',
          path,
          detail: `title length ${parsed.title.length}`,
        });
      }
    }
    if (!parsed.description) issue(errors, 'missing-description', path, 'meta description is missing');
    else {
      const key = parsed.description;
      if (!descriptions.has(key)) descriptions.set(key, []);
      descriptions.get(key).push(path);
      if (parsed.description.length < DESC_MIN || parsed.description.length > DESC_MAX) {
        warnings.push({
          code: parsed.description.length < DESC_MIN ? 'description-short' : 'description-long',
          path,
          detail: `description length ${parsed.description.length}`,
        });
      }
    }
    if (parsed.h1Count !== 1) {
      issue(errors, parsed.h1Count === 0 ? 'missing-h1' : 'multiple-h1', path, `H1 count is ${parsed.h1Count}`);
    }
    if (!parsed.noindex) {
      if (!parsed.canonical) issue(errors, 'missing-canonical', path, 'canonical is missing');
      else if (!/^https?:\/\//i.test(parsed.canonical)) {
        issue(errors, 'relative-canonical', path, `canonical is relative: ${parsed.canonical}`);
      } else {
        const expected = expectedCanonical(path);
        const got = parsed.canonical.replace(/\/$/, path === '/' ? '' : '');
        const want = expected.replace(/\/$/, path === '/' ? '' : '');
        const gotNorm = parsed.canonical === `${SITE_ORIGIN}` ? `${SITE_ORIGIN}/` : parsed.canonical;
        if (gotNorm !== expected && parsed.canonical !== expected) {
          issue(errors, 'canonical-mismatch', path, `canonical ${parsed.canonical} does not match ${expected}`);
        }
        void got;
        void want;
      }
    }
    for (const block of parsed.jsonLd) {
      try {
        JSON.parse(block);
      } catch (err) {
        issue(errors, 'jsonld-parse', path, `JSON-LD does not parse: ${err.message}`);
      }
    }
    if (parsed.html.includes('\u2014') || parsed.html.includes('&mdash;')) {
      issue(errors, 'em-dash', path, 'em-dash in public copy');
    }
    const lower = parsed.html.toLowerCase();
    for (const phrase of BANNED_PHRASES) {
      if (lower.includes(phrase)) issue(errors, 'banned-phrase', path, `banned phrase: ${phrase}`);
    }
    if (parsed.words < THIN_WORDS) {
      warnings.push({ code: 'thin-content', path, detail: `${parsed.words} words` });
    }
  }

  for (const [title, paths] of titles) {
    if (paths.length > 1) issue(errors, 'duplicate-title', paths.join(', '), `duplicate title: ${title}`);
  }
  for (const [desc, paths] of descriptions) {
    if (paths.length > 1) issue(errors, 'duplicate-description', paths.join(', '), `duplicate description: ${desc}`);
  }

  const { pageUrls, allLocs } = readSitemapUrls(distDir);
  if (!pageUrls.length) issue(errors, 'missing-sitemap', '/sitemap-index.xml', 'no sitemap URLs found');

  const sitemapPaths = new Set();
  for (const loc of allLocs) {
    const path = pathOnly(loc);
    if (!resolveBuiltFile(distDir, path) && !resolveBuiltFile(distDir, `${path.replace(/\/$/, '')}/`)) {
      issue(errors, 'sitemap-missing-file', path, `sitemap URL has no built file: ${loc}`);
    }
  }
  for (const loc of pageUrls) {
    const path = normalizePath(pathOnly(loc));
    const withSlash = path.endsWith('/') || path.endsWith('.html') || path === '/' ? path : `${path}/`;
    sitemapPaths.add(withSlash);
    sitemapPaths.add(path);
    const file = resolveBuiltFile(distDir, path) || resolveBuiltFile(distDir, withSlash);
    if (!file) {
      issue(errors, 'sitemap-missing-file', path, `sitemap URL has no built file: ${loc}`);
      continue;
    }
    if (file.endsWith('.html')) {
      const parsed = parsePage(readFileSync(file, 'utf8'));
      if (parsed.noindex) issue(errors, 'noindex-in-sitemap', withSlash, 'noindex page is listed in the sitemap');
    }
  }

  const linked = new Set();
  for (const page of pages) {
    for (const href of page.parsed.hrefs) {
      if (!isInternalHref(href)) continue;
      const rawPath = hrefToPath(href);
      const path = normalizePath(rawPath);
      const rule = redirs.get(path) || redirs.get(path.replace(/\/$/, '') || '/') || (path !== '/' ? redirs.get(`${path.replace(/\/$/, '')}/`) : null);
      const targetPath = rule ? normalizePath(rule.to) : path;
      const built = resolveBuiltFile(distDir, targetPath) || resolveBuiltFile(distDir, path);
      if (!built) {
        issue(errors, 'broken-internal-link', page.path, `broken internal link ${href}`);
        continue;
      }
      if (built.endsWith('.html')) {
        const targetPagePath = fileToPath(distDir, built);
        linked.add(targetPagePath);
        const target = byPath.get(targetPagePath);
        if (target && !target.parsed.noindex) {
          const listed = sitemapPaths.has(targetPagePath) || sitemapPaths.has(targetPagePath.replace(/\/$/, '') || '/');
          if (!listed) {
            issue(errors, 'linked-missing-sitemap', targetPagePath, `indexable linked page is missing from the sitemap (linked from ${page.path})`);
          }
        }
      }
    }
  }
  void linked;

  return { errors, warnings, info };
}

export function formatReport(result) {
  const lines = [];
  for (const row of result.errors) lines.push(`ERROR ${row.code} ${row.path}: ${row.detail}`);
  for (const row of result.warnings) lines.push(`WARN ${row.code} ${row.path}: ${row.detail}`);
  for (const row of result.info) lines.push(`INFO ${row.code} ${row.path}: ${row.detail}`);
  const warnCounts = {};
  for (const row of result.warnings) warnCounts[row.code] = (warnCounts[row.code] || 0) + 1;
  lines.push(`errors: ${result.errors.length}`);
  lines.push(`warnings: ${result.warnings.length}`);
  for (const [code, n] of Object.entries(warnCounts).sort()) lines.push(`warnings.${code}: ${n}`);
  lines.push(`info: ${result.info.length}`);
  return lines.join('\n');
}

function isCli() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(entry).href;
  } catch {
    return false;
  }
}

if (isCli()) {
  const distDir = process.argv[2] || join(process.cwd(), 'dist');
  const result = auditSite(distDir);
  console.log(formatReport(result));
  process.exit(result.errors.length ? 1 : 0);
}
