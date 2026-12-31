// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { caseMetaDescription } from '../src/utils/public-ledger';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');
const snapshot = JSON.parse(readFileSync(join(ROOT, 'src/data/public-ledger/snapshot.json'), 'utf8'));
const BANNED = ['satellite communications', 'incident command', 'enterprise operations'];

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
  it('builds a 150 to 160 character snippet from the CVE id and a trimmed summary', () => {
    const seen = new Set<string>();
    for (const row of snapshot.cases) {
      const built = caseMetaDescription(row.cveId, row.description);
      expect(built.startsWith(`${row.cveId}:`), row.id).toBe(true);
      expect(built.length, `${row.id} ${built}`).toBeGreaterThanOrEqual(150);
      expect(built.length, `${row.id} ${built}`).toBeLessThanOrEqual(160);
      expect(built).not.toContain('\u2014');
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
});
