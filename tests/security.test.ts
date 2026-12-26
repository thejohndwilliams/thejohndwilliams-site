// @vitest-environment node
// Security regression locks: headers, disclosure file, workflow pins,
// and the public /security/ page. Added with the /security/ draft.
import { describe, it, expect, beforeAll } from 'vitest';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const execAsync = promisify(exec);
const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const HEADERS = join(ROOT, 'public', '_headers');
const SECURITY_TXT = join(ROOT, 'public', '.well-known', 'security.txt');
const WORKFLOWS = join(ROOT, '.github', 'workflows');
const BANNED = ['satellite communications', 'incident command', 'enterprise operations'];

function headerBlock(src: string): string {
  const lines = src.split('\n');
  const start = lines.findIndex((line) => line.trim() === '/*');
  expect(start).toBeGreaterThan(-1);
  const collected: string[] = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '' || (!line.startsWith(' ') && !line.startsWith('\t') && line.trim() !== '')) break;
    collected.push(line);
  }
  return collected.join('\n');
}

function headerValue(block: string, name: string): string {
  const re = new RegExp(`^\\s*${name}:\\s*(.+)$`, 'im');
  const match = block.match(re);
  expect(match, `${name} missing`).toBeTruthy();
  return (match as RegExpMatchArray)[1].trim();
}

describe('security locks: public/_headers', () => {
  const src = readFileSync(HEADERS, 'utf8');
  const block = headerBlock(src);
  const csp = headerValue(block, 'Content-Security-Policy');

  it('CSP keeps the required directives and refuses script unsafe-inline', () => {
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain('upgrade-insecure-requests');
    expect(csp).not.toContain("script-src 'unsafe-inline'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).toContain("style-src 'self'");
    expect(csp).toContain("style-src-attr 'unsafe-inline'");
  });

  it('HSTS is two years, includes subdomains, and carries preload', () => {
    const hsts = headerValue(block, 'Strict-Transport-Security');
    expect(hsts).toContain('max-age=63072000');
    expect(hsts).toContain('includeSubDomains');
    expect(hsts).toContain('preload');
  });

  it('baseline browser isolation headers stay strict', () => {
    expect(headerValue(block, 'X-Content-Type-Options')).toBe('nosniff');
    expect(headerValue(block, 'X-Frame-Options')).toBe('DENY');
    expect(headerValue(block, 'Referrer-Policy').length).toBeGreaterThan(0);
    expect(headerValue(block, 'Permissions-Policy').length).toBeGreaterThan(0);
    expect(headerValue(block, 'Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(headerValue(block, 'Cross-Origin-Resource-Policy')).toBe('same-origin');
    expect(headerValue(block, 'Access-Control-Allow-Origin')).toBe('https://thejohndwilliams.com');
  });
});

describe('security locks: RFC 9116 security.txt', () => {
  const src = readFileSync(SECURITY_TXT, 'utf8');

  it('carries Contact, Expires, and Canonical', () => {
    expect(src).toMatch(/^Contact:\s+\S+/m);
    expect(src).toMatch(/^Expires:\s+\S+/m);
    expect(src).toMatch(/^Canonical:\s+https:\/\/thejohndwilliams\.com\/\.well-known\/security\.txt\s*$/m);
  });

  it('Expires is an ISO timestamp more than 60 days ahead', () => {
    const match = src.match(/^Expires:\s+(\S+)\s*$/m);
    expect(match).toBeTruthy();
    const raw = (match as RegExpMatchArray)[1];
    const expires = Date.parse(raw);
    expect(Number.isNaN(expires), raw).toBe(false);
    expect(raw).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/);
    const sixtyDays = 60 * 24 * 60 * 60 * 1000;
    expect(expires - Date.now()).toBeGreaterThan(sixtyDays);
  });
});

describe('security locks: GitHub workflows', () => {
  const files = readdirSync(WORKFLOWS).filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'));

  it('finds the workflow files', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    it(`${file} declares permissions and pins external uses to 40-char SHAs`, () => {
      const body = readFileSync(join(WORKFLOWS, file), 'utf8');
      expect(body, `${file} permissions`).toMatch(/^permissions:\s*$/m);
      const uses = Array.from(body.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm), (m) => m[1]);
      expect(uses.length, `${file} uses`).toBeGreaterThan(0);
      for (const ref of uses) {
        if (ref.startsWith('./')) continue;
        expect(ref, `${file} ${ref}`).toMatch(/^[^@]+@[0-9a-f]{40}$/);
      }
    });
  }
});

describe('security locks: built /security/ page', () => {
  beforeAll(async () => {
    if (!existsSync(join(DIST, 'security', 'index.html'))) {
      await execAsync('npx astro build');
    }
  }, 120000);

  it('ships, is linked from the footer, and stays free of em-dash and banned phrases', () => {
    const pagePath = join(DIST, 'security', 'index.html');
    expect(existsSync(pagePath)).toBe(true);
    const html = readFileSync(pagePath, 'utf8');
    expect(html).toContain('Security');
    expect(html).toContain('curl -sI https://thejohndwilliams.com/');
    expect(html).toContain("dig +short TXT _dmarc.thejohndwilliams.com");
    expect(html).not.toContain('\u2014');
    const lower = html.toLowerCase();
    for (const phrase of BANNED) expect(lower, phrase).not.toContain(phrase);

    // The figure at the top is counted from the tables under it.
    const count = (re: RegExp) => (html.match(re) ?? []).length;
    const live = count(/class="sec-status"/g);
    const pending = new Set([...html.matchAll(/<td>([^<]+)<\/td>\s*<td class="sec-status is-pending"/g)].map((m) => (/DNSSEC|^DS /.test(m[1]) ? 'ds' : m[1])));
    expect(html).toContain(`${live} controls are live. ${pending.size} are still to do.`);

    const home = readFileSync(join(DIST, 'index.html'), 'utf8');
    expect(home).toContain('href="/security/"');

    const sitemap = readdirSync(DIST)
      .filter((name) => name.startsWith('sitemap') && name.endsWith('.xml'))
      .map((name) => readFileSync(join(DIST, name), 'utf8'))
      .join('');
    expect(sitemap).toContain('/security/');
  });
});
