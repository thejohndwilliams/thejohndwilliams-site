// A body of work. The photograph nearest the middle of the screen gives the
// room its color and lights its mark among the hours. The arrow keys walk from
// one to the next. Black Sky ends on its proof: the recorded photograph turns
// into the printed one as the page moves.
import { prefersReducedMotion } from '../lib/motion';

let end: AbortController | null = null;

function init(): void {
  end?.abort();
  const wall = document.querySelector<HTMLElement>('[data-body]');
  if (!wall) return;
  end = new AbortController();
  const { signal } = end;
  const rows = [...wall.querySelectorAll<HTMLElement>('[data-row]')];
  const ground = document.querySelector<HTMLElement>('[data-ground]');
  const hours = document.querySelector<HTMLElement>('[data-hours]');
  const marks = [...(hours?.querySelectorAll<HTMLElement>('i') ?? [])];
  const proof = document.querySelector<HTMLElement>('[data-sky-proof]');
  const moves = !prefersReducedMotion();
  if (proof && moves) proof.classList.add('is-live');
  let at = -1;
  let due = 0;

  const settle = (i: number) => {
    if (i === at) return;
    at = i;
    const { row = '', light, shadow } = rows[i].dataset;
    const files = row.split(' ');
    const next = ground?.querySelector<HTMLElement>('i:not(.is-on)');
    if (next) {
      next.style.setProperty('--light', `rgb(${light})`);
      next.style.setProperty('--shade', `rgb(${shadow})`);
      ground!.querySelector('.is-on')?.classList.remove('is-on');
      next.classList.add('is-on');
    }
    marks.forEach((m) => m.classList.toggle('is-now', files.includes(m.dataset.file!)));
  };

  const draw = () => {
    due = 0;
    const middle = innerHeight / 2;
    const boxes = rows.map((r) => r.getBoundingClientRect());
    const off = boxes.map((b) => Math.max(b.top - middle, middle - b.bottom, 0));
    settle(off.indexOf(Math.min(...off)));
    // Outside the wall the room is dark and the hours are put away.
    const lit = boxes[0].top < innerHeight * 0.7 && boxes[boxes.length - 1].bottom > innerHeight * 0.45;
    ground?.classList.toggle('is-lit', lit);
    hours?.classList.toggle('is-lit', lit);
    if (!proof || !moves) return;
    const { top, height } = proof.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -top / (height - innerHeight)));
    const k = Math.min(1, Math.max(0, (p - 0.22) / 0.5));
    proof.style.setProperty('--k', (k * k * (3 - 2 * k)).toFixed(3));
  };
  const ask = () => { due ||= requestAnimationFrame(draw); };
  addEventListener('scroll', ask, { passive: true, signal });
  addEventListener('resize', ask, { passive: true, signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(due));
  draw();

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step || (e.target as HTMLElement).closest('input, textarea, [role="slider"]')) return;
    e.preventDefault();
    // From the opening, the first step is the first photograph.
    const here = rows[0].getBoundingClientRect().top > innerHeight * 0.5 ? -1 : at;
    const to = rows[Math.min(rows.length - 1, Math.max(0, here + step))];
    to.scrollIntoView({ block: 'center', behavior: moves ? 'smooth' : 'auto' });
  }, { signal });
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => { end?.abort(); end = null; });
