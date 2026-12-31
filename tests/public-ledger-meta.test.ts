// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { caseMetaDescription } from '../src/utils/public-ledger';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');
const snapshot = JSON.parse(readFileSync(join(ROOT, 'src/data/public-ledger/snapshot.json'), 'utf8'));
const BANNED = ['satellite communications', 'incident command', 'enterprise operations'];
const TRAILING_STOP = ['from', 'the', 'a', 'an', 'of', 'to', 'in', 'and', 'or', 'by', 'for', 'with'];

function lastWord(text: string): string {
  const stripped = text.replace(/[.!?]+$/g, '').trim();
  const parts = stripped.split(/\s+/);
  return (parts[parts.length - 1] || '').replace(/[^A-Za-z]+$/g, '').toLowerCase();
}

function decode(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function metaOf(html: string): string {
  const m = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  return m ? decode(m[1]) : '';
}

describe('Public Ledger case meta descriptions', () => {
  it('builds a clean snippet from the CVE id and a trimmed summary', () => {
    const seen = new Set<string>();
    for (const row of snapshot.cases) {
      const built = caseMetaDescription(row.cveId, row.description);
      expect(built.startsWith(`${row.cveId}:`), row.id).toBe(true);
      expect(built.length, `${row.id} ${built}`).toBeGreaterThanOrEqual(80);
      expect(built.length, `${row.id} ${built}`).toBeLessThanOrEqual(160);
      expect(built).not.toContain('\u2014');
      expect(built).not.toContain('...');
      expect(built).not.toContain('…');
      expect(TRAILING_STOP, `${row.id} ends with ${lastWord(built)}: ${built}`).not.toContain(lastWord(built));
      const lower = built.toLowerCase();
      for (const phrase of BANNED) expect(lower, `${row.id} ${phrase}`).not.toContain(phrase);
      expect(seen.has(built), built).toBe(false);
      seen.add(built);

      const html = readFileSync(join(DIST, 'work/public-ledger/cases', row.id, 'index.html'), 'utf8');
      const meta = metaOf(html);
      expect(meta, row.id).toBe(built);
    }
    expect(seen.size).toBe(snapshot.cases.length);
  });

  it('does not leave a dangling From the fragment after a word-boundary cut', () => {
    const built = caseMetaDescription(
      'CVE-2026-125690',
      'Multiple security weaknesses in affected TeamViewer Clients, including improper authentication validation and memory corruption. Extra words that push this past the snippet limit.',
    );
    expect(built.endsWith('From the')).toBe(false);
    expect(TRAILING_STOP).not.toContain(lastWord(built));
    expect(built.length).toBeLessThanOrEqual(160);
  });
});
