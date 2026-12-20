// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

const execAsync = promisify(exec);
const ROOT = process.cwd();
// Dedicated outDir so this suite never races build.test.ts over dist/.
const DIST = path.join(ROOT, 'dist-ledger-test');
const DATA = path.join(ROOT, 'src/data/public-ledger');

const snapshot = JSON.parse(fs.readFileSync(path.join(DATA, 'snapshot.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(DATA, 'manifest.json'), 'utf8'));

const BANNED = ['satellite communications', 'incident command', 'enterprise operations'];
const RULE_IDS = new Set(['R1', 'R2', 'R3', 'R4']);
const SHA256 = /^[a-f0-9]{64}$/;
const RUN_STATUS = new Set(['ok', 'partial', 'failed']);

function sha256File(file: string) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function readDist(rel: string) {
  return fs.readFileSync(path.join(DIST, rel), 'utf8');
}

function walkHtml(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'full') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkHtml(full));
    else if (entry.name.endsWith('.html') || entry.name.endsWith('.json') || entry.name.endsWith('.xml') || entry.name.endsWith('.txt') || entry.name.endsWith('.csv')) {
      out.push(full);
    }
  }
  return out;
}

beforeAll(async () => {
  await execAsync(`npx astro build --outDir "${DIST}"`);
}, 120000);

describe('Public Ledger snapshot and manifest', () => {
  it('locks required snapshot and manifest fields', () => {
    expect(snapshot.schemaVersion).toBe('1.0.0');
    expect(snapshot.ruleSetVersion).toBe('v1');
    expect(snapshot.runId).toMatch(/^RUN-\d{3}$/);
    expect(RUN_STATUS.has(snapshot.runStatus)).toBe(true);
    expect(snapshot.label).toBe('Static snapshot');
    expect(snapshot.snapshotAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(Array.isArray(snapshot.cases)).toBe(true);
    expect(snapshot.cases.length).toBeGreaterThan(0);
    expect(snapshot.counts.records).toBe(snapshot.cases.length);

    expect(manifest.schemaVersion).toBe(snapshot.schemaVersion);
    expect(manifest.ruleSetVersion).toBe(snapshot.ruleSetVersion);
    expect(manifest.runId).toBe(snapshot.runId);
    expect(RUN_STATUS.has(manifest.runStatus)).toBe(true);
    expect(manifest.epssModelVersion).toMatch(/^v\d{4}\.\d{2}\.\d{2}$/);
    expect(manifest.sources).toHaveLength(3);
    for (const source of manifest.sources) {
      expect(source.url).toMatch(/^https:\/\//);
      expect(source.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(source.sha256).toMatch(SHA256);
      expect(RUN_STATUS.has(source.status)).toBe(true);
    }
    if (manifest.sources.some((s: { status: string }) => s.status !== 'ok')) {
      expect(manifest.runStatus).not.toBe('ok');
    }
  });

  it('manifest SHA-256 values match the committed raw files', () => {
    for (const source of manifest.sources) {
      const file = path.join(ROOT, source.rawFile);
      expect(fs.existsSync(file), source.rawFile).toBe(true);
      expect(sha256File(file)).toBe(source.sha256);
    }
    expect(sha256File(path.join(DATA, 'snapshot.json'))).toBe(manifest.snapshotSha256);
  });

  it('every case references rule IDs from rule set v1', () => {
    const defined = new Set(snapshot.rules.map((r: { id: string }) => r.id));
    expect([...defined].sort()).toEqual(['R1', 'R2', 'R3', 'R4']);
    for (const row of snapshot.cases) {
      expect(Array.isArray(row.rulesFired)).toBe(true);
      for (const id of row.rulesFired) {
        expect(RULE_IDS.has(id), `${row.cveId} ${id}`).toBe(true);
        expect(defined.has(id)).toBe(true);
      }
      expect(['High', 'Elevated', 'Watch']).toContain(row.band);
      expect(['open', 'reviewed', 'closed']).toContain(row.recordedState);
      expect(Array.isArray(row.stateHistory)).toBe(true);
      expect(row.stateHistory.length).toBeGreaterThan(0);
    }
  });

  it('snapshot JSON carries no em-dash and no banned phrase', () => {
    const files = walkHtml(DATA);
    expect(files.length).toBeGreaterThan(2);
    for (const file of files) {
      const body = fs.readFileSync(file, 'utf8');
      expect(body, file).not.toContain('\u2014');
      const lower = body.toLowerCase();
      for (const phrase of BANNED) expect(lower, `${file} ${phrase}`).not.toContain(phrase);
    }
  });
});

describe('Public Ledger routes', () => {
  it('builds the new routes, lists them in the sitemap, and links them from /work/', () => {
    expect(fs.existsSync(DIST), 'dist-ledger-test missing').toBe(true);
    const routes = [
      'work/public-ledger/index.html',
      'work/public-ledger/cases/index.html',
      'work/public-ledger/method/index.html',
      'work/public-ledger/evals/index.html',
      'work/public-ledger/evals/method/index.html',
    ];
    for (const rel of routes) {
      expect(fs.existsSync(path.join(DIST, rel)), rel).toBe(true);
    }
    for (const row of snapshot.cases) {
      const rel = path.join('work/public-ledger/cases', row.id, 'index.html');
      expect(fs.existsSync(path.join(DIST, rel)), rel).toBe(true);
    }
    const sitemap = fs.readFileSync(path.join(DIST, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).toContain('/work/public-ledger/');
    expect(sitemap).toContain('/work/public-ledger/cases/');
    expect(sitemap).toContain('/work/public-ledger/method/');
    expect(sitemap).toContain('/work/public-ledger/evals/');
    expect(sitemap).toContain('/work/public-ledger/evals/method/');
    expect(sitemap).toContain(`/work/public-ledger/cases/${snapshot.cases[0].id}/`);
    const work = readDist('work/index.html');
    expect(work).toContain('href="/work/public-ledger/"');
  });

  it('binds every figure on the overview to the run ID and labels the static snapshot', () => {
    const page = readDist('work/public-ledger/index.html');
    expect(page).toContain('Static snapshot');
    expect(page).not.toContain('Live snapshot');
    expect(page.toLowerCase()).not.toContain('tonight');
    expect(page).toContain(snapshot.runId);
    expect(page).toContain(`data-run-id="${snapshot.runId}"`);
    const figures = page.match(/data-run-id="[^"]+"/g) || [];
    expect(figures.length).toBeGreaterThan(5);
    for (const fig of figures) expect(fig).toBe(`data-run-id="${snapshot.runId}"`);
    expect(page).toContain(String(snapshot.counts.records));
    expect(page).toContain(String(snapshot.counts.kevMatches));
  });

  it('provenance panel carries the exact NVD, KEV and EPSS attribution lines', () => {
    const page = readDist('work/public-ledger/method/index.html');
    expect(page).toContain('This product uses the NVD API but is not endorsed or certified by the NVD.');
    expect(page).toContain('Known Exploited Vulnerabilities catalog, CISA, distributed under CC0 1.0. Not endorsed by CISA or DHS.');
    expect(page).toContain('EPSS scores: see EPSS at https://www.first.org/epss');
    expect(page).toContain('Derived from NVD data');
    expect(page).toContain('Built from public data published by NVD, CISA and FIRST, with code written for this site. No private or employer data.');
    expect(page).toContain(manifest.sources[0].sha256);
    expect(page).toContain(snapshot.runId);
  });

  it('new routes and their JSON carry no em-dash and no banned phrase', () => {
    const files = [
      ...walkHtml(path.join(DIST, 'work/public-ledger')),
      path.join(DATA, 'snapshot.json'),
      path.join(DATA, 'manifest.json'),
    ];
    for (const file of files) {
      const body = fs.readFileSync(file, 'utf8');
      expect(body, file).not.toContain('\u2014');
      const lower = body.toLowerCase();
      for (const phrase of BANNED) expect(lower, `${file} ${phrase}`).not.toContain(phrase);
    }
  });
});

describe('Work regrouping for The Public Ledger', () => {
  it('places the flagship link before the five case study links and keeps The parts and the Resume pill', () => {
    const work = readDist('work/index.html');
    const flagship = work.indexOf('href="/work/public-ledger/"');
    expect(flagship).toBeGreaterThan(-1);
    expect(work).toContain('The parts');
    expect(work).toContain('Résumé (PDF)');
    expect(work).toContain('href="/files/John-D-Williams-Resume.pdf"');
    for (const href of [
      '/work/enforcement-gates/',
      '/work/verification-gate/',
      '/work/figure-proof/',
      '/work/agent-governance/',
      '/work/signal-triage/',
    ]) {
      expect(work.indexOf(`href="${href}"`), href).toBeGreaterThan(flagship);
    }
  });

  it('each of the five case studies links to /work/public-ledger/', () => {
    for (const slug of ['enforcement-gates', 'verification-gate', 'figure-proof', 'agent-governance', 'signal-triage']) {
      const page = readDist(`work/${slug}/index.html`);
      expect(page, slug).toContain('href="/work/public-ledger/');
      expect(page, slug).toContain('class="enf-next"');
    }
  });
});
