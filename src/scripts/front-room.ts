// The front room. Photographs below the fold wait and then dissolve in; an old
// address that belongs to the archive is passed on to it.
import { prefersReducedMotion } from '../lib/motion';

let watch: IntersectionObserver | null = null;

function init(): void {
  watch?.disconnect();
  watch = null;
  const room = document.querySelector('[data-front]');
  if (!room) return;
  const { search, hash } = window.location;
  if (/[?&]photo=/.test(search) || /^#(gallery-|by-color|one-light|two-lights)/.test(hash)) {
    window.location.replace(`/photography/archive/${search}${hash}`);
    return;
  }
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) return;
  watch = new IntersectionObserver((seen) => {
    for (const e of seen) {
      if (!e.isIntersecting) continue;
      watch?.unobserve(e.target);
      const img = e.target.querySelector('img');
      const show = () => e.target.classList.remove('is-waiting');
      if (img && !img.complete) { img.addEventListener('load', show, { once: true }); img.addEventListener('error', show, { once: true }); } else show();
    }
  }, { rootMargin: '0px 0px -12% 0px' });
  room.querySelectorAll('.front__print').forEach((p) => {
    // Coming back up the page, or landing in the middle of it, nothing hides.
    if (p.getBoundingClientRect().top < innerHeight) return;
    p.classList.add('is-waiting');
    watch?.observe(p);
  });
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => { watch?.disconnect(); watch = null; });
