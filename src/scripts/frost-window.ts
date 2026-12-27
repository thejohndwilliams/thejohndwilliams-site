/**
 * The frosted pane on /beyond/. The glass clears under the hand and frosts
 * over again behind it. Nobody is told to do anything: when the pane is
 * reached, one slow stroke is drawn across it, and the frost comes back.
 *
 * Live glass (hero-frost.ts) wherever there is a real graphics card, phones
 * included: the pane is small and still most of the time. Two stills and a
 * moving mask everywhere else. It draws only while something
 * is changing on screen. Reduced motion: no stroke and no live glass, the
 * clear circle simply stands where the hand puts it.
 */
import { prefersReducedMotion } from '../lib/motion';
import { GH, GW, makeGlass } from './hero-frost';

const STROKE = 3400;
const REFROST = 2600;
const DISSOLVE = 1100;

let end: (() => void) | null = null;

type Hand = { x: number; y: number };

/** One easy stroke, left to right, at the height where the detail is. */
const stroke = (t: number, level: number): Hand => {
  const e = t * t * (3 - 2 * t);
  return { x: 0.12 + 0.76 * e, y: level + 0.12 * Math.sin(e * Math.PI * 2) };
};

function init(): void {
  end?.();
  const root = document.querySelector<HTMLElement>('[data-pane]');
  const host = root?.querySelector<HTMLElement>('[data-pane-glass]');
  const photo = root?.querySelector<HTMLImageElement>('[data-pane-photo]');
  const near = root?.querySelector<HTMLImageElement>('[data-pane-near]');
  const far = root?.querySelector<HTMLImageElement>('[data-pane-far]');
  const choice = root?.querySelector<HTMLElement>('[data-pane-choice]');
  if (!root || !host || !photo || !near || !far || !choice) return;
  if (window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return;

  const ctl = new AbortController();
  const { signal } = ctl;
  const still = prefersReducedMotion();
  choice.hidden = false;

  let glass: ReturnType<typeof makeGlass> = null;
  let canvas: HTMLCanvasElement | null = null;
  const clear = new Float32Array(GW * GH);
  let raf = 0;
  let last = 0;
  let seen = false;
  let stroked = still;
  let strokeAt = -1;
  let hand: Hand | null = null;
  let was: Hand | null = null;
  let turn = 1;
  let level = Number(choice.querySelector<HTMLElement>('[aria-pressed="true"]')?.dataset.y ?? 50) / 100;
  let openness = still ? 1 : 0;
  let kind = Number(root.dataset.glass ?? 0);

  const rest = () => { window.cancelAnimationFrame(raf); raf = 0; };
  const wake = () => {
    if (raf || !seen || signal.aborted) return;
    last = performance.now();
    raf = window.requestAnimationFrame(step);
  };

  const pour = (h: Hand, dt: number) => {
    const from = was ?? h;
    const as = glass?.aspect() ?? 1.78;
    // Fill the path since the last frame, so a quick hand leaves no beads.
    const n = Math.max(1, Math.min(10, Math.ceil(Math.hypot((h.x - from.x) * as, h.y - from.y) / 0.06)));
    const amount = 1 - Math.exp(-dt / 70);
    for (let s = 1; s <= n; s += 1) {
      const hx = from.x + ((h.x - from.x) * s) / n;
      const hy = 1 - (from.y + ((h.y - from.y) * s) / n);
      for (let j = 0; j < GH; j += 1) {
        const dy = (j + 0.5) / GH - hy;
        if (Math.abs(dy) > 0.49) continue;
        for (let i = 0; i < GW; i += 1) {
          const dx = ((i + 0.5) / GW - hx) * as;
          const d = dx * dx + dy * dy;
          if (d > 0.24) continue;
          const k = j * GW + i;
          const want = Math.min(1, 1.35 * Math.exp(-d / 0.05));
          if (want > clear[k]) clear[k] += (want - clear[k]) * amount;
        }
      }
    }
  };

  function step(t: number) {
    raf = 0;
    if (signal.aborted) return;
    const dt = Math.min(50, t - last);
    last = t;
    if (!stroked && !hand) {
      if (strokeAt < 0) strokeAt = 0;
      strokeAt += dt;
      if (strokeAt >= STROKE) stroked = true;
    } else if (hand) stroked = true;
    const at = hand ?? (stroked ? null : stroke(strokeAt / STROKE, level));
    let busy = Boolean(at);

    if (glass) {
      const fade = Math.exp(-dt / REFROST);
      let top = 0;
      for (let k = 0; k < clear.length; k += 1) {
        clear[k] *= fade;
        if (clear[k] > top) top = clear[k];
      }
      if (at) pour(at, dt);
      if (turn < 1) { turn = Math.min(1, turn + dt / DISSOLVE); busy = true; }
      if (top > 0.02) busy = true; else if (!at) clear.fill(0);
      glass.paint(clear, turn, kind);
    } else {
      const aim = at ? 1 : 0;
      openness += (aim - openness) * (1 - Math.exp(-dt / (at ? 160 : 900)));
      if (Math.abs(aim - openness) > 0.004) busy = true;
      root!.style.setProperty('--clear-to', openness.toFixed(3));
      if (at) {
        root!.style.setProperty('--x', `${(at.x * 100).toFixed(2)}%`);
        root!.style.setProperty('--y', `${(at.y * 100).toFixed(2)}%`);
      }
    }
    was = at;
    if (busy) raf = window.requestAnimationFrame(step);
  }

  const place = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    hand = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    if (still) {
      root.style.setProperty('--x', `${(hand.x * 100).toFixed(2)}%`);
      root.style.setProperty('--y', `${(hand.y * 100).toFixed(2)}%`);
      return;
    }
    wake();
  };
  const leave = () => { hand = null; if (!still) wake(); };
  host.addEventListener('pointerdown', place, { signal });
  host.addEventListener('pointermove', place, { signal });
  host.addEventListener('pointerleave', leave, { signal });
  host.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); }, { signal });
  host.addEventListener('pointercancel', leave, { signal });

  const load = () => {
    if (!glass || !photo.naturalWidth) return;
    glass.load(photo);
    glass.paint(clear, turn, kind);
  };

  choice.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-src]');
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    choice.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    const next = new Image();
    next.sizes = photo.sizes;
    next.srcset = b.dataset.set || '';
    next.src = b.dataset.src || '';
    void next.decode().catch(() => {}).then(async () => {
      if (signal.aborted || b.getAttribute('aria-pressed') !== 'true') return;
      photo.srcset = next.srcset;
      photo.src = next.src;
      photo.alt = b.dataset.alt || '';
      near.src = b.dataset.near || '';
      far.src = b.dataset.far || '';
      await photo.decode().catch(() => {});
      if (signal.aborted) return;
      level = Number(b.dataset.y) / 100;
      kind = Number(b.dataset.glass ?? 0);
      root.dataset.glass = String(kind);
      if (still) {
        root.style.setProperty('--x', `${b.dataset.x}%`);
        root.style.setProperty('--y', `${b.dataset.y}%`);
        return;
      }
      // The new light dissolves in under the frost, then the stroke shows it.
      if (glass) { clear.fill(0); turn = 0; load(); }
      stroked = false;
      strokeAt = glass ? -1 : 0;
      wake();
    });
  }, { signal });

  const start = async () => {
    if (!photo.complete) await new Promise((r) => { photo.addEventListener('load', r, { once: true, signal }); photo.addEventListener('error', r, { once: true, signal }); });
    await photo.decode().catch(() => {});
    if (signal.aborted) return;
    if (!still) {
      canvas = document.createElement('canvas');
      canvas.className = 'pane__live';
      canvas.setAttribute('aria-hidden', 'true');
      try { glass = makeGlass(canvas, host); load(); } catch { glass = null; }
      if (glass) {
        host.appendChild(canvas);
        root.classList.add('is-live');
        let wide = host.clientWidth;
        const ro = new ResizeObserver(() => {
          if (signal.aborted || host.clientWidth === wide) return;
          wide = host.clientWidth;
          load();
        });
        ro.observe(host);
        signal.addEventListener('abort', () => ro.disconnect(), { once: true });
        canvas.addEventListener('webglcontextlost', () => { glass = null; root.classList.remove('is-live'); canvas?.remove(); }, { signal });
      }
    }
    if (!glass && !still) root.style.setProperty('--clear-to', '0');
    const io = new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1].isIntersecting;
      if (seen) wake(); else rest();
    }, { threshold: 0.45 });
    io.observe(host);
    signal.addEventListener('abort', () => io.disconnect(), { once: true });
  };

  // Nothing is loaded until the pane is near.
  const soon = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    soon.disconnect();
    void start();
  }, { rootMargin: '500px 0px' });
  soon.observe(host);

  end = () => {
    ctl.abort();
    rest();
    soon.disconnect();
    glass?.end();
    canvas?.remove();
    root.classList.remove('is-live');
    end = null;
  };
}

const w = window as Window & { __frostWindow?: boolean };
if (!w.__frostWindow) {
  w.__frostWindow = true;
  document.addEventListener('astro:before-swap', () => end?.());
  document.addEventListener('astro:after-swap', init);
}
init();
