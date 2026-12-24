// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  createWorld,
  readTelemetry,
  setGateThreshold,
  setSourceY,
  stepWorld,
  selectGate,
  pad2,
} from '../src/utils/systems-atlas';

const ROOT = process.cwd();

describe('systems atlas math', () => {
  it('starts empty and advances on a step', () => {
    const world = createWorld(17, 12);
    expect(world.tick).toBe(0);
    expect(world.packets).toHaveLength(0);
    stepWorld(world);
    expect(world.tick).toBe(1);
    expect(world.packets.length).toBeGreaterThan(0);
  });

  it('a high threshold holds or drops packets that a low threshold would pass', () => {
    const open = createWorld(3, 8);
    const shut = createWorld(3, 8);
    for (const gate of open.gates) setGateThreshold(open, gate.id, 0);
    for (const gate of shut.gates) setGateThreshold(shut, gate.id, 1);
    for (let i = 0; i < 120; i += 1) {
      stepWorld(open);
      stepWorld(shut);
    }
    expect(readTelemetry(open).passed).toBeGreaterThan(readTelemetry(shut).passed);
    expect(readTelemetry(shut).dropped).toBeGreaterThan(0);
  });

  it('selects a gate and clamps the source', () => {
    const world = createWorld(1, 4);
    selectGate(world, 3);
    expect(world.selected).toBe(3);
    setSourceY(world, 1.8);
    expect(world.sourceY).toBe(1);
    setSourceY(world, -2);
    expect(world.sourceY).toBe(0);
    expect(pad2(4)).toBe('04');
  });
});

describe('systems atlas isolation', () => {
  it('lives under /beyond and loads its script only on that route', () => {
    const page = readFileSync(join(ROOT, 'src/pages/beyond/systems-atlas.astro'), 'utf8');
    expect(page).toContain('data-systems-atlas');
    expect(page).toContain('../../scripts/systems-atlas.ts');
    expect(page).toContain('width="960"');
    expect(page).toContain('height="540"');
    expect(page).not.toContain('\u2014');
    const beyond = readFileSync(join(ROOT, 'src/pages/beyond.astro'), 'utf8');
    expect(beyond).toContain('href="/beyond/systems-atlas/"');
    for (const rel of [
      'src/pages/index.astro',
      'src/pages/work.astro',
      'src/pages/photography/index.astro',
      'src/pages/about.astro',
    ]) {
      const body = readFileSync(join(ROOT, rel), 'utf8');
      expect(body, rel).not.toContain('systems-atlas');
    }
  });

  it('keeps reduced-motion and abort hygiene in the client runtime', () => {
    const script = readFileSync(join(ROOT, 'src/scripts/systems-atlas.ts'), 'utf8');
    expect(script).toContain('prefersReducedMotion');
    expect(script).toContain('AbortController');
    expect(script).toContain('astro:before-swap');
    expect(script).toContain("tier === 'still'");
    expect(script).not.toMatch(/https?:\/\/cdn|unpkg|jsdelivr/);
  });

  it('built primary routes do not mention the atlas script', () => {
    const dist = join(ROOT, 'dist');
    if (!existsSync(join(dist, 'index.html'))) return;
    for (const rel of ['index.html', 'work/index.html', 'photography/index.html', 'about/index.html']) {
      const html = readFileSync(join(dist, rel), 'utf8');
      expect(html, rel).not.toContain('systems-atlas');
      expect(html, rel).not.toContain('data-systems-atlas');
    }
    const atlas = readFileSync(join(dist, 'beyond/systems-atlas/index.html'), 'utf8');
    expect(atlas).toContain('data-systems-atlas');
    expect(atlas).not.toContain('\u2014');
    expect(atlas).not.toMatch(/<script type="module">/);
    expect(atlas).not.toMatch(/<script>/);
  });
});
