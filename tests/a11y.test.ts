// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { JSDOM } from 'jsdom';
import { computeAccessibleName } from 'dom-accessibility-api';

const execAsync = promisify(exec);
// Build to a dedicated dir so this file never races build.test.ts over dist/.
const OUT = path.join(process.cwd(), 'dist-a11y-test');

// A fast, deterministic, layout-free a11y guard for the DOM/ARIA failure modes
// that broke CI (label-content-name-mismatch) and their neighbours. Built on
// dom-accessibility-api — the same accessible-name engine axe uses internally —
// because axe's own rules silently no-op in jsdom (no layout = "everything is
// invisible"). Color-contrast / target-size still belong to CI's real-browser
// Lighthouse run; this is the pre-push smoke detector.

const norm = (s?: string | null) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
const SEL = 'button, a[href], [role="button"], [role="link"], summary';

// Visible text = text a sighted user reads: textContent minus aria-hidden,
// visually-hidden (.sr-only), and decorative <svg> descendants.
function visibleText(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('[aria-hidden="true"], .sr-only, svg').forEach((n) => n.remove());
  return norm(clone.textContent);
}

function audit(html: string): string[] {
  // inlineStylesheets: 'always' (2026-07-01) ships the full CSS bundle in
  // <style> blocks that jsdom's CSSOM DOES apply — but jsdom never evaluates
  // media queries, so responsive utilities (`hidden md:flex`) collapse to
  // display:none and computeAccessibleName reports real, labelled controls
  // as nameless. This harness is layout-free by design (see header note):
  // strip inline styles so it keeps auditing DOM/ARIA semantics only.
  // CSS-aware checks (contrast, visibility) remain the Lighthouse run's job.
  const dom = new JSDOM(html.replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''));
  const doc = dom.window.document;
  const issues: string[] = [];
  const controls = Array.from(doc.querySelectorAll(SEL));

  for (const el of controls) {
    // aria-hidden and [hidden] remove the control from the accessibility tree.
    // The back-to-top button ships aria-hidden until scroll reveals it, and
    // enforcement-gates' Reset button ships [hidden] until a handle moves.
    if ((el as Element).closest('[aria-hidden="true"], [hidden]')) continue;
    const name = norm(computeAccessibleName(el as any));
    const vis = visibleText(el);
    // label-content-name-mismatch: visible text must be contained in the name.
    // Space-insensitive containment (Astro 7 chassis, 2026-07-31): the v7 HTML
    // compressor collapses inter-element whitespace, so our concatenated
    // visible text loses the spaces the accessible-name algorithm inserts
    // between nodes. Screen readers compare words, not byte runs; comparing
    // with spaces stripped preserves the rule's intent under either compiler.
    const squash = (s: string) => s.replace(/\s+/g, '');
    if (vis && name && !squash(name).includes(squash(vis))) {
      issues.push(`label-content-name-mismatch: visible "${vis}" not in accessible name "${name}" — ${(el as Element).outerHTML.slice(0, 100)}`);
    }
    // every control/link must have a non-empty accessible name.
    if (!name) issues.push(`missing-accessible-name: ${(el as Element).outerHTML.slice(0, 100)}`);
  }

  doc.querySelectorAll('img').forEach((img) => {
    if (!img.hasAttribute('alt')) issues.push(`image-alt: <img src="${img.getAttribute('src')}"> has no alt`);
  });
  if (!norm(doc.querySelector('title')?.textContent)) issues.push('document-title: missing/empty <title>');
  if (!doc.documentElement.getAttribute('lang')) issues.push('html-has-lang: <html> missing lang');

  const seen: Record<string, number> = {};
  doc.querySelectorAll('[id]').forEach((el) => { const id = (el as Element).id; seen[id] = (seen[id] || 0) + 1; });
  for (const [id, n] of Object.entries(seen)) if (n > 1) issues.push(`duplicate-id: #${id} appears ${n}x`);

  dom.window.close();
  return issues;
}

const PAGES = ['index.html', 'about/index.html', 'work/index.html', 'work/signal-triage/index.html', 'work/enforcement-gates/index.html', 'work/agent-governance/index.html', 'work/verification-gate/index.html', 'work/figure-proof/index.html', 'work/public-ledger/index.html', 'work/public-ledger/cases/index.html', 'work/public-ledger/method/index.html', 'work/public-ledger/evals/index.html', 'work/public-ledger/evals/method/index.html', 'work/public-ledger/cases/cve-2022-0342/index.html', 'measured-light/index.html', 'photography/index.html', 'beyond/index.html', 'beyond/depth/index.html', 'beyond/surface/index.html', 'beyond/texture/index.html', 'beyond/systems-atlas/index.html', 'depth/index.html', 'grown/index.html', 'privacy/index.html', 'security/index.html'];

describe('Accessibility — DOM/ARIA smoke test (dom-accessibility-api)', () => {
  beforeAll(async () => {
    await execAsync(`npx astro build --outDir "${OUT}"`);
  }, 60000);

  it('harness catches label-content-name-mismatch (smoke detector has batteries)', () => {
    const bad =
      '<!DOCTYPE html><html lang="en"><head><title>t</title></head><body>' +
      '<button aria-label="Toggle background"><span>Dim</span></button></body></html>';
    expect(audit(bad).some((i) => i.startsWith('label-content-name-mismatch'))).toBe(true);
  });

  for (const page of PAGES) {
    it(`${page} has no DOM/ARIA a11y violations`, () => {
      const html = fs.readFileSync(path.join(OUT, page), 'utf-8');
      const issues = audit(html);
      expect(issues, issues.join('\n')).toEqual([]);
    });
  }
});
