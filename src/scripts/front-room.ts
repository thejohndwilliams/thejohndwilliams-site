// The front room. Photographs below the fold wait, and then arrive by their own
// light (arrive.ts); an old address that belongs to the archive is passed on.
import { veil } from './arrive';
import { prefersReducedMotion } from '../lib/motion';

let watch: IntersectionObserver | null = null;

function init(): void {
  watch?.disconnect();
  watch = null;
  const room = document.querySelector('[data-front]');
  if (!room) return;
  try { sessionStorage.setItem('jw-photo-from', 'room'); } catch {}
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
      const show = () => {
        const lift = img ? veil(img) : null;
        e.target.classList.add(lift ? 'by-light' : 'by-fade');
        e.target.classList.remove('is-waiting');
        void lift?.();
      };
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

// Through a door: the photograph on it becomes the opening of the page behind.
// It is named only for that one crossing, and the crossing waits (a second at
// most) for the opening to be ready, so nothing goes black in between.
const NAME = 'body-door';
type Crossing = Event & { sourceElement?: Element; newDocument: Document; loader: () => Promise<void> };
document.addEventListener('astro:before-preparation', (e) => {
  const ev = e as Crossing;
  const print = ev.sourceElement?.closest('.is-door a')?.querySelector<HTMLImageElement>('img');
  if (!print || prefersReducedMotion() || !('startViewTransition' in document)) return;
  const load = ev.loader;
  ev.loader = async () => {
    await load();
    const opening = ev.newDocument.querySelector<HTMLImageElement>('[data-body-hero]');
    if (!opening) return;
    opening.style.setProperty('view-transition-name', NAME);
    print.style.setProperty('view-transition-name', NAME);
    const media = matchMedia('(max-width: 640px)').matches;
    const source = opening.closest('picture')?.querySelector<HTMLSourceElement>(`source[type="image/avif"]${media ? '[media]' : ':not([media])'}`);
    if (!source) return;
    const ahead = new Image();
    ahead.sizes = source.sizes;
    ahead.srcset = source.srcset;
    await Promise.race([ahead.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1000))]);
  };
});
document.addEventListener('astro:page-load', () => {
  const opening = document.querySelector<HTMLElement>('[data-body-hero]');
  if (opening) setTimeout(() => opening.style.removeProperty('view-transition-name'), 1200);
});
