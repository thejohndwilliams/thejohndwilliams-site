/**
 * One light passes down the page. Each [data-passing] is given --passing, 0 to 1:
 * it comes up as the element rises into the window, stays while it can be read,
 * and goes down as it leaves by the top. Scroll drives it, so it runs backwards
 * too. Reduced motion and no script leave --passing unset, which is full.
 */
import { motionAllowed } from './scrub';

let stop: AbortController | null = null;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const soft = (t: number) => t * t * (3 - 2 * t);

function init(): void {
  stop?.abort();
  stop = null;
  const lit = Array.from(document.querySelectorAll<HTMLElement>('[data-passing]'));
  if (!lit.length || !motionAllowed()) return;
  stop = new AbortController();
  const { signal } = stop;
  const last = new Map<HTMLElement, string>();
  let raf = 0;
  const frame = () => {
    raf = 0;
    const vh = window.innerHeight;
    // Read everything, then write.
    const next = lit.map((el) => {
      const r = el.getBoundingClientRect();
      const up = clamp((vh * 0.98 - r.top) / (vh * 0.42));
      const away = clamp(r.bottom / (vh * 0.36));
      return soft(Math.min(up, away)).toFixed(3);
    });
    lit.forEach((el, i) => {
      if (last.get(el) === next[i]) return;
      last.set(el, next[i]);
      el.style.setProperty('--passing', next[i]);
    });
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(frame); };
  window.addEventListener('scroll', ask, { passive: true, signal });
  window.addEventListener('resize', ask, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(raf));
  frame();
}

const w = window as Window & { __passing?: boolean };
if (!w.__passing) {
  w.__passing = true;
  document.addEventListener('astro:before-swap', () => stop?.abort());
  document.addEventListener('astro:after-swap', init);
}
init();
