// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { kpiFromLatest, heatLevel } from '../src/utils/eval-dashboard';
import { evalHistory, evalLatest } from '../src/utils/public-ledger-evals';
import { categories, totalImages } from '../src/data/photography';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');

describe('phase 3 platform cohesion', () => {
  it('keeps empty eval KPIs honest when no live run exists', () => {
    const kpi = kpiFromLatest(evalLatest, evalHistory);
    expect(evalLatest.status).toBe('no-live-run');
    expect(kpi.passRate).toBeNull();
    expect(kpi.regressions).toBeNull();
    expect(heatLevel(null)).toBe('empty');
  });

  it('ships the eval dashboard KPI strip, heatmap, trend and gate log', () => {
    const page = readFileSync(join(SRC, 'pages/work/public-ledger/evals/index.astro'), 'utf8');
    expect(page).toContain('data-eval-kpi');
    expect(page).toContain('data-heat-cell');
    expect(page).toContain('data-eval-trend');
    expect(page).toContain('data-disclose');
    expect(page).toContain('No live eval run yet');
    const script = readFileSync(join(SRC, 'scripts/public-ledger-evals.ts'), 'utf8');
    expect(script).toContain("/api/ledger/evals/latest.json");
    expect(script).not.toMatch(/openai\.com|api\.x\.ai|anthropic\.com|generativelanguage/);
  });

  it('unifies the six case studies: finding first, shared metadata, the body-of-work rail', () => {
    const studies = [
      'src/pages/work/public-ledger/index.astro',
      'src/pages/work/enforcement-gates.astro',
      'src/pages/work/verification-gate.astro',
      'src/pages/work/figure-proof.astro',
      'src/pages/work/agent-governance.astro',
      'src/pages/work/signal-triage.astro',
    ];
    for (const file of studies) {
      const body = readFileSync(join(ROOT, file), 'utf8');
      expect(body, file).toContain('CaseStudyMeta');
      // 2026-12-26 (John: more shown, less said): a study opens on its finding.
      // The gate strip and the second print of the cover photograph retired.
      expect(body, file).not.toContain('CaseGateStrip');
      expect(body, file).not.toContain('SpecimenPlate');
      const opening = body.search(/class="(enf-lede|pl-lede)"/);
      expect(opening, file).toBeGreaterThan(-1);
      expect(body.indexOf('<CaseStudyMeta'), file).toBeGreaterThan(opening);
      expect(body, file).toContain('CaseStudyRail');
    }
    expect(readFileSync(join(SRC, 'styles/case-study-print.css'), 'utf8')).toContain('.enf-meta');
    expect(readFileSync(join(SRC, 'styles/work-print.css'), 'utf8').length).toBeGreaterThan(0);
  });

  it('keeps photography JSON-LD gallery counts aligned with distinct files', () => {
    const distinct = new Set(categories.flatMap((cat) => cat.images.map((img) => img.file))).size;
    expect(totalImages).toBe(distinct);
    const gallery = readFileSync(join(SRC, 'pages/photography/index.astro'), 'utf8');
    expect(gallery).toContain("'@type': 'ImageGallery'");
    expect(gallery).not.toContain('from-black/50');
    expect(gallery).toContain('width={hero.hero.w}');
    expect(gallery).toContain('height={hero.hero.h}');
    expect(gallery).not.toContain('glass-luminous group relative overflow-hidden block w-full break-inside-avoid');
    if (existsSync(join(DIST, 'photography/index.html'))) {
      const html = readFileSync(join(DIST, 'photography/index.html'), 'utf8');
      const match = html.match(/"@type":"ImageGallery"[\s\S]*?"image":\[(.*?)\]/);
      expect(match).toBeTruthy();
    }
  });

  it('gives photo rooms Escape-to-gallery and keeps native width caps', () => {
    const detail = readFileSync(join(SRC, 'scripts/photo-detail.ts'), 'utf8');
    expect(detail).toContain("e.key === 'Escape'");
    expect(detail).toContain("e.key === 'ArrowLeft'");
    expect(detail).toContain("e.key === 'ArrowRight'");
    const frames = readFileSync(join(SRC, 'styles/photo-frames.css'), 'utf8');
    expect(frames).toContain('max-width:min(100%');
  });
});
