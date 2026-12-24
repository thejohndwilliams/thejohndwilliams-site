/**
 * Systems atlas: Canvas 2D policy-gate routing study.
 * Isolated to /beyond/systems-atlas/. Listeners bind through one
 * AbortController aborted on re-init and on astro:before-swap.
 * Reduced motion holds a stepped field. Lean devices drop trails.
 */

import { prefersReducedMotion } from '../lib/motion';
import {
  ATLAS_HEIGHT,
  ATLAS_WIDTH,
  createWorld,
  formatScore,
  gateAt,
  nearestPacket,
  pad2,
  readTelemetry,
  selectGate,
  setGateThreshold,
  setSourceY,
  stepWorld,
  type World,
} from '../utils/systems-atlas';

type Tier = 'full' | 'lean' | 'still';

let abort: AbortController | null = null;
let raf = 0;

function readTier(): Tier {
  if (prefersReducedMotion()) return 'still';
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const cores = nav.hardwareConcurrency || 8;
  const memory = nav.deviceMemory ?? 8;
  if (nav.connection?.saveData || cores <= 4 || memory <= 4) return 'lean';
  return 'full';
}

function capFor(tier: Tier): number {
  if (tier === 'lean') return 18;
  if (tier === 'still') return 12;
  return 36;
}

function resizeCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || ATLAS_WIDTH;
  const cssH = Math.round(cssW * (ATLAS_HEIGHT / ATLAS_WIDTH));
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function paint(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  world: World,
  probe: { x: number; y: number },
  trails: boolean,
): void {
  const w = canvas.clientWidth || ATLAS_WIDTH;
  const h = canvas.clientHeight || ATLAS_HEIGHT;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(244, 234, 222, 0.12)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i += 1) {
    const y = (h * i) / 5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const sourceX = 0.06 * w;
  const sourceY = world.sourceY * h;
  ctx.fillStyle = '#F4EADE';
  ctx.beginPath();
  ctx.arc(sourceX, sourceY, 4, 0, Math.PI * 2);
  ctx.fill();

  for (const gate of world.gates) {
    const x = gate.x * w;
    const lit = gate.id === world.selected;
    ctx.strokeStyle = lit ? '#F4EADE' : 'rgba(244, 234, 222, 0.28)';
    ctx.lineWidth = lit ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x, h - 16);
    ctx.stroke();
    const gap = (1 - gate.threshold) * (h - 48);
    ctx.fillStyle = lit ? 'rgba(244, 234, 222, 0.16)' : 'rgba(244, 234, 222, 0.06)';
    ctx.fillRect(x - 5, 24 + gap, 10, h - 48 - gap);
    ctx.fillStyle = lit ? '#F4EADE' : 'rgba(244, 234, 222, 0.55)';
    ctx.font = '11px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(pad2(gate.id), x - 7, 14);
  }

  for (const packet of world.packets) {
    const x = packet.x * w;
    const y = packet.y * h;
    if (trails && packet.state === 'flight') {
      ctx.strokeStyle = 'rgba(244, 234, 222, 0.18)';
      ctx.beginPath();
      ctx.moveTo(Math.max(0, x - 18), y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.fillStyle = packet.state === 'held' ? 'rgba(198, 180, 152, 0.9)' : '#F4EADE';
    ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
  }

  ctx.strokeStyle = 'rgba(244, 234, 222, 0.45)';
  ctx.beginPath();
  ctx.moveTo(probe.x * w - 8, probe.y * h);
  ctx.lineTo(probe.x * w + 8, probe.y * h);
  ctx.moveTo(probe.x * w, probe.y * h - 8);
  ctx.lineTo(probe.x * w, probe.y * h + 8);
  ctx.stroke();
}

function writeTelemetry(root: HTMLElement, world: World, probeNote: string): void {
  const t = readTelemetry(world);
  const set = (sel: string, value: string) => {
    const el = root.querySelector(sel);
    if (el) el.textContent = value;
  };
  set('[data-atlas-tick]', pad2(t.tick % 100));
  set('[data-atlas-flight]', pad2(t.inFlight));
  set('[data-atlas-held]', pad2(t.held));
  set('[data-atlas-passed]', pad2(t.passed));
  set('[data-atlas-dropped]', pad2(t.dropped));
  set('[data-atlas-hops]', t.meanHops.toFixed(2));
  set('[data-atlas-threshold]', formatScore(t.threshold));
  set('[data-atlas-gate]', pad2(t.selected));
  const probe = root.querySelector('[data-atlas-probe]');
  if (probe) probe.textContent = probeNote;
  const range = root.querySelector<HTMLInputElement>('[data-atlas-range]');
  if (range && document.activeElement !== range) {
    range.value = String(Math.round(t.threshold * 100));
    range.setAttribute('aria-valuenow', range.value);
  }
  root.querySelectorAll<HTMLButtonElement>('[data-atlas-gate-btn]').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.atlasGateBtn === String(t.selected) ? 'true' : 'false');
  });
}

export function teardownSystemsAtlas(): void {
  abort?.abort();
  abort = null;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

export function initSystemsAtlas(): void {
  teardownSystemsAtlas();
  const root = document.querySelector<HTMLElement>('[data-systems-atlas]');
  if (!root) return;
  const canvas = root.querySelector<HTMLCanvasElement>('[data-atlas-canvas]');
  if (!canvas) return;

  abort = new AbortController();
  const { signal } = abort;
  const tier = readTier();
  root.dataset.atlasTier = tier;
  const world = createWorld(17, capFor(tier));
  const probe = { x: 0.5, y: 0.5 };
  let running = tier === 'full' || tier === 'lean';
  let ctx = resizeCanvas(canvas);
  let last = 0;
  const minFrame = tier === 'lean' ? 32 : 16;
  const trails = tier === 'full';

  const controls = root.querySelector<HTMLElement>('[data-atlas-controls]');
  if (controls) controls.hidden = false;
  const rangeWrap = root.querySelector<HTMLElement>('[data-atlas-range-wrap]');
  if (rangeWrap) rangeWrap.hidden = false;

  const note = (): string => {
    const hit = nearestPacket(world, probe.x, probe.y);
    if (!hit) return `Probe ${formatScore(probe.x)} ${formatScore(probe.y)}. No packet under the mark.`;
    return `Packet ${pad2(hit.id)} score ${formatScore(hit.score)}, ${hit.state}.`;
  };

  const draw = () => {
    if (!ctx) ctx = resizeCanvas(canvas);
    if (!ctx) return;
    paint(ctx, canvas, world, probe, trails);
    writeTelemetry(root, world, note());
  };

  const stepOnce = () => {
    stepWorld(world);
    draw();
  };

  const loop = (now: number) => {
    raf = 0;
    if (signal.aborted) return;
    if (running && now - last >= minFrame) {
      last = now;
      stepWorld(world);
      draw();
    } else if (running) {
      draw();
    }
    if (running && !signal.aborted) raf = requestAnimationFrame(loop);
  };

  const startLoop = () => {
    if (tier === 'still') {
      running = false;
      draw();
      return;
    }
    if (!raf && running) raf = requestAnimationFrame(loop);
  };

  const pointerPos = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / Math.max(1, rect.width),
      y: (event.clientY - rect.top) / Math.max(1, rect.height),
    };
  };

  let dragging: 'probe' | 'source' | null = null;

  canvas.addEventListener(
    'pointerdown',
    (event) => {
      canvas.setPointerCapture(event.pointerId);
      const pos = pointerPos(event);
      probe.x = pos.x;
      probe.y = pos.y;
      const gate = gateAt(world, pos.x, pos.y);
      if (gate) selectGate(world, gate.id);
      dragging = pos.x < 0.12 ? 'source' : 'probe';
      if (dragging === 'source') setSourceY(world, pos.y);
      draw();
    },
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (event) => {
      if (!dragging) return;
      const pos = pointerPos(event);
      probe.x = pos.x;
      probe.y = pos.y;
      if (dragging === 'source') setSourceY(world, pos.y);
      draw();
    },
    { signal },
  );
  const endDrag = () => {
    dragging = null;
  };
  canvas.addEventListener('pointerup', endDrag, { signal });
  canvas.addEventListener('pointercancel', endDrag, { signal });

  canvas.addEventListener(
    'keydown',
    (event) => {
      const step = event.shiftKey ? 0.08 : 0.03;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        probe.x = Math.max(0, probe.x - step);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        probe.x = Math.min(1, probe.x + step);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        probe.y = Math.max(0, probe.y - step);
        if (probe.x < 0.12) setSourceY(world, probe.y);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        probe.y = Math.min(1, probe.y + step);
        if (probe.x < 0.12) setSourceY(world, probe.y);
      } else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        stepOnce();
        return;
      } else if (event.key === '[' || event.key === '-') {
        event.preventDefault();
        setGateThreshold(world, world.selected, readTelemetry(world).threshold - 0.05);
      } else if (event.key === ']' || event.key === '=' || event.key === '+') {
        event.preventDefault();
        setGateThreshold(world, world.selected, readTelemetry(world).threshold + 0.05);
      } else if (event.key >= '1' && event.key <= '4') {
        event.preventDefault();
        selectGate(world, Number(event.key));
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        const fresh = createWorld(17, capFor(tier));
        Object.assign(world, fresh);
      } else {
        return;
      }
      draw();
    },
    { signal },
  );

  root.querySelector('[data-atlas-step]')?.addEventListener('click', () => stepOnce(), { signal });
  root.querySelector('[data-atlas-reset]')?.addEventListener(
    'click',
    () => {
      const fresh = createWorld(17, capFor(tier));
      Object.assign(world, fresh);
      draw();
    },
    { signal },
  );
  const runBtn = root.querySelector<HTMLButtonElement>('[data-atlas-run]');
  const syncRun = () => {
    if (!runBtn) return;
    runBtn.setAttribute('aria-pressed', running ? 'true' : 'false');
    runBtn.textContent = running ? 'Hold' : 'Run';
  };
  runBtn?.addEventListener(
    'click',
    () => {
      if (tier === 'still') {
        stepOnce();
        return;
      }
      running = !running;
      syncRun();
      if (running) startLoop();
      else draw();
    },
    { signal },
  );
  if (tier === 'still' && runBtn) {
    runBtn.hidden = true;
  }
  syncRun();

  root.querySelectorAll<HTMLButtonElement>('[data-atlas-gate-btn]').forEach((btn) => {
    btn.addEventListener(
      'click',
      () => {
        selectGate(world, Number(btn.dataset.atlasGateBtn));
        draw();
      },
      { signal },
    );
  });

  root.querySelector<HTMLInputElement>('[data-atlas-range]')?.addEventListener(
    'input',
    (event) => {
      const input = event.currentTarget as HTMLInputElement;
      setGateThreshold(world, world.selected, Number(input.value) / 100);
      draw();
    },
    { signal },
  );

  window.addEventListener(
    'resize',
    () => {
      ctx = resizeCanvas(canvas);
      draw();
    },
    { signal },
  );

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else if (running) {
      startLoop();
    }
  }, { signal });

  if (tier === 'still') {
    for (let i = 0; i < 24; i += 1) stepWorld(world);
    running = false;
  }
  draw();
  startLoop();
}

function boot(): void {
  initSystemsAtlas();
}

boot();
document.addEventListener('astro:page-load', boot);
document.addEventListener('astro:before-swap', teardownSystemsAtlas);
