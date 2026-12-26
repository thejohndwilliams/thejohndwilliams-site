/**
 * A series on one wall. A print opens in place beside its note; its caption
 * shows the proof. The proof arrives first, then the photograph. Reduced
 * motion hangs everything finished.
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

function hangWall(wall: HTMLElement, signal: AbortSignal, still: boolean): void {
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

    // The caption proves itself: the frame keeps only what it claims.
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

function close(): void {
  ctl?.abort();
  ctl = null;
  observers.splice(0).forEach((o) => o.disconnect());
}

function init(): void {
  close();
  const walls = document.querySelectorAll<HTMLElement>('[data-wall]');
  if (!walls.length) return;
  ctl = new AbortController();
  const still = prefersReducedMotion();
  document.documentElement.classList.toggle('wall-moves', !still);
  walls.forEach((wall) => hangWall(wall, ctl!.signal, still));
}

const w = window as Window & { __seriesWall?: boolean };
if (!w.__seriesWall) {
  w.__seriesWall = true;
  document.addEventListener('astro:before-swap', close);
  document.addEventListener('astro:after-swap', init);
}
init();
