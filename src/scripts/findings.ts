/**
 * Each finding plays once, as it is reached. The drawing is finished in the
 * HTML; this only hides it for a moment and lets it draw. Reduced motion and
 * no script show it finished.
 */
import { prefersReducedMotion } from '../lib/motion';

let watcher: IntersectionObserver | null = null;

function init(): void {
  watcher?.disconnect();
  watcher = null;
  const figures = document.querySelectorAll<HTMLElement>('[data-finding]');
  if (!figures.length) return;
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    document.documentElement.classList.remove('figures-move');
    figures.forEach((el) => el.classList.add('is-in'));
    return;
  }
  document.querySelectorAll<SVGElement>('.fig [data-d]').forEach((el) => el.style.setProperty('--d', el.dataset.d ?? '0'));
  document.documentElement.classList.add('figures-move');
  watcher = new IntersectionObserver((entries, io) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  }, { threshold: 0.12 });
  figures.forEach((el) => watcher?.observe(el));
}

const w = window as Window & { __findings?: boolean };
if (!w.__findings) {
  w.__findings = true;
  document.addEventListener('astro:before-swap', () => { watcher?.disconnect(); });
  document.addEventListener('astro:after-swap', init);
}
init();
