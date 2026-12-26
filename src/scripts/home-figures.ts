/**
 * Home, below the opening: the wall, the archive in columns, the six findings.
 * One AbortController per page life; everything is released on
 * astro:before-swap. With reduced motion every figure is shown finished.
 */
import { prefersReducedMotion } from '../lib/motion';

let ctl: AbortController | null = null;
const observers: IntersectionObserver[] = [];

function whenSeen(el: Element, amount: number, run: () => void): void {
  if (!('IntersectionObserver' in window)) { run(); return; }
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    run();
  }, { threshold: amount });
  io.observe(el);
  observers.push(io);
}

/* ---------- One light ---------- */
function initWall(signal: AbortSignal, still: boolean): void {
  const wall = document.querySelector<HTMLElement>('[data-wall]');
  if (!wall) return;
  const pieces = Array.from(wall.querySelectorAll<HTMLElement>('.piece'));

  pieces.forEach((piece) => {
    if (!still) whenSeen(piece, 0.35, () => piece.classList.add('is-in'));

    const hang = piece.querySelector<HTMLButtonElement>('.piece__hang');
    hang?.addEventListener('click', () => {
      const was = piece.classList.contains('is-open');
      pieces.forEach((p) => {
        p.classList.remove('is-open');
        p.querySelector('.piece__hang')?.setAttribute('aria-expanded', 'false');
        p.querySelector('.piece__note')?.setAttribute('inert', '');
      });
      if (was) return;
      piece.classList.add('is-open');
      hang.setAttribute('aria-expanded', 'true');
      piece.querySelector('.piece__note')?.removeAttribute('inert');
      window.setTimeout(() => {
        if (signal.aborted) return;
        const pad = parseFloat(getComputedStyle(wall).paddingLeft) || 0;
        wall.scrollTo({
          left: wall.scrollLeft + piece.getBoundingClientRect().left - wall.getBoundingClientRect().left - pad,
          behavior: still ? 'auto' : 'smooth',
        });
      }, still ? 0 : 420);
    }, { signal });

    // "5.0% light" proves itself: the frame keeps only those pixels.
    const share = piece.querySelector<HTMLButtonElement>('.piece__share');
    if (!share) return;
    const show = (on: boolean) => {
      piece.classList.toggle('is-lit', on);
      share.setAttribute('aria-pressed', String(on));
    };
    share.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(true); }, { signal });
    share.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(false); }, { signal });
    share.addEventListener('click', (e) => {
      if ((e as PointerEvent).pointerType === 'mouse') return;
      show(!piece.classList.contains('is-lit'));
    }, { signal });
  });
}

/* ---------- The archive ---------- */
type Tone = { f: string; t: string; m: number; s: number[]; c: Array<string | null>; w: number; h: number };

function initArchive(signal: AbortSignal, still: boolean): void {
  const root = document.querySelector<HTMLElement>('[data-tones]');
  const data = document.getElementById('tones-data');
  const canvas = root?.querySelector<HTMLCanvasElement>('canvas');
  const hand = root?.querySelector<HTMLElement>('[data-hand]');
  const plate = root?.querySelector<HTMLAnchorElement>('[data-plate]');
  const pic = plate?.querySelector<HTMLImageElement>('img');
  const name = plate?.querySelector<HTMLElement>('[data-name]');
  const rank = plate?.querySelector<HTMLElement>('[data-rank]');
  if (!root || !data || !canvas || !hand || !plate || !pic || !name || !rank) return;
  const tones = JSON.parse(data.textContent || '[]') as Tone[];
  const N = tones.length;
  const home = Number(root.dataset.rest || 0);
  const x2d = canvas.getContext('2d');
  if (!x2d || !N) return;

  let grown = still ? 1 : 0;
  let at = home;
  let raf = 0;
  signal.addEventListener('abort', () => window.cancelAnimationFrame(raf), { once: true });

  const draw = () => {
    const r = canvas.getBoundingClientRect();
    const d = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round(r.width * d);
    const H = Math.round(r.height * d);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    x2d.clearRect(0, 0, W, H);
    const gap = r.width > 700 ? 2 * d : 1;
    const w = (W - gap * (N - 1)) / N;
    for (let i = 0; i < N; i += 1) {
      // Each column rises a beat after the one before it, darkest first.
      const g = Math.max(0, Math.min(1, grown * 1.9 - (i / N) * 0.9));
      if (g <= 0) continue;
      const k = 1 - (1 - g) ** 3;
      const x0 = Math.round(i * (w + gap));
      const x1 = Math.round(i * (w + gap) + w);
      let y = H;
      const { s, c } = tones[i];
      for (let z = 0; z < 11; z += 1) {
        const h = s[z] * H * k;
        const colour = c[z];
        if (h > 0 && colour) { x2d.fillStyle = colour; x2d.fillRect(x0, y - h, x1 - x0, h + 0.7); }
        y -= h;
      }
    }
  };

  const place = (i: number) => {
    at = Math.max(0, Math.min(N - 1, i));
    const t = tones[at];
    const W = canvas.clientWidth;
    const x = ((at + 0.5) / N) * W;
    root.style.setProperty('--at', `${x}px`);
    const pw = plate.offsetWidth;
    root.style.setProperty('--plate', `${Math.max(0, Math.min(W - pw, x - pw / 2))}px`);
    if (pic.dataset.f !== t.f) {
      pic.dataset.f = t.f;
      pic.src = `/images/photography/thumb/${t.f}.webp`;
      pic.width = t.w;
      pic.height = t.h;
      name.textContent = t.t;
      rank.textContent = `${at + 1} of ${N}`;
      plate.href = `/photography/${t.f}/`;
    }
    hand.setAttribute('aria-valuenow', String(at + 1));
    hand.setAttribute('aria-valuetext', `${t.t}, ${at + 1} of ${N}, average lightness ${t.m} of 100`);
  };

  const pick = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    root.classList.add('is-held');
    place(Math.floor(((e.clientX - r.left) / r.width) * N));
  };
  hand.addEventListener('pointermove', pick, { signal });
  hand.addEventListener('pointerdown', pick, { signal });
  hand.addEventListener('click', (e) => {
    if ((e as PointerEvent).pointerType === 'mouse') plate.click();
  }, { signal });
  hand.addEventListener('keydown', (e) => {
    const move: Record<string, number> = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageDown: at - 10, PageUp: at + 10, Home: 0, End: N - 1 };
    if (e.key === 'Enter') { plate.click(); return; }
    if (!(e.key in move)) return;
    e.preventDefault();
    root.classList.add('is-held');
    place(move[e.key]);
  }, { signal });

  new ResizeObserver((_, ro) => {
    if (signal.aborted) { ro.disconnect(); return; }
    draw();
    place(at);
  }).observe(canvas);

  place(home);
  draw();
  if (still) { root.classList.add('is-grown'); return; }

  // Once: the columns rise, then the reading walks from the darkest frame to
  // the violet sunset, stopping on the way. Any hand on it takes over.
  whenSeen(canvas, 0.45, () => {
    const stops = (root.dataset.stops || '').split(',').filter(Boolean).map(Number);
    const t0 = performance.now();
    place(stops[0] ?? home);
    const tick = (t: number) => {
      if (signal.aborted) return;
      grown = Math.min(1, (t - t0) / 1500);
      draw();
      if (grown < 1) { raf = window.requestAnimationFrame(tick); return; }
      root.classList.add('is-grown');
      let k = 0;
      const next = () => {
        if (signal.aborted || root.classList.contains('is-held')) return;
        k += 1;
        if (k >= stops.length) return;
        place(stops[k]);
        window.setTimeout(next, 1150);
      };
      window.setTimeout(next, 700);
    };
    raf = window.requestAnimationFrame(tick);
  });
}

/* ---------- The findings ---------- */
function initFindings(still: boolean): void {
  document.querySelectorAll<HTMLElement>('[data-finding]').forEach((el) => {
    if (still) { el.classList.add('is-in'); return; }
    whenSeen(el, 0.5, () => el.classList.add('is-in'));
  });
}

export function initHomeFigures(): void {
  closeHomeFigures();
  if (!document.querySelector('[data-home]')) return;
  ctl = new AbortController();
  const still = prefersReducedMotion();
  document.documentElement.classList.toggle('home-moves', !still);
  initWall(ctl.signal, still);
  initArchive(ctl.signal, still);
  initFindings(still);
}

export function closeHomeFigures(): void {
  ctl?.abort();
  ctl = null;
  observers.splice(0).forEach((o) => o.disconnect());
}
