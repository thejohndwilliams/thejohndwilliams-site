/**
 * A photograph is carried from room to room. Follow a link to a photograph
 * and the frame already on screen travels to its place on the next page; go
 * back and it returns to the wall it came from. Everything else dissolves.
 * Chromium and Safari draw it; elsewhere, and under reduced motion, the page
 * changes as it always did.
 */
import { prefersReducedMotion } from '../lib/motion';

const PHOTO = /^\/photography\/(?!archive\/?$)([^/]+)\/?$/;
const slugOf = (path: string) => PHOTO.exec(path)?.[1] ?? '';
const MAIN = '.print__body picture img';
const PATIENCE = 450;

let held: HTMLElement | null = null;
let carrying = false;
let leaving = '';

const wait = (ms: number) => new Promise<void>((done) => { window.setTimeout(done, ms); });

function inView(el: Element | null | undefined): el is HTMLImageElement {
  if (!(el instanceof HTMLImageElement) || !el.complete || !el.naturalWidth) return false;
  const r = el.getBoundingClientRect();
  return r.width > 20 && r.height > 20 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
}

function drop(): void {
  if (held) held.style.viewTransitionName = '';
  held = null;
  document.querySelectorAll<HTMLElement>('[data-carried]').forEach((el) => el.removeAttribute('data-carried'));
  document.documentElement.classList.remove('is-carrying');
}

/** The frame on this page that shows where the visitor is going. */
function frameFor(source: Element | undefined): HTMLElement | null {
  const own = source?.querySelector('img');
  if (inView(own)) return own;
  const hung = source?.closest('.piece')?.querySelector('.piece__photo');
  if (inView(hung)) return hung;
  if (source?.closest('#lightbox')) {
    const open = document.getElementById('lightbox-img');
    if (inView(open)) return open;
  }
  const main = document.querySelector(MAIN);
  return inView(main) ? main : null;
}

/** Decode the next photograph before the page turns, up to a limit. */
async function readyPicture(doc: Document): Promise<void> {
  const picture = doc.querySelector(MAIN)?.closest('picture');
  if (!picture) return;
  const copy = document.importNode(picture, true);
  const img = copy.querySelector('img');
  await Promise.race([img?.decode?.().catch(() => {}), wait(PATIENCE)]);
}

document.addEventListener('astro:before-preparation', (e) => {
  const ev = e as Event & { from: URL; to: URL; sourceElement?: Element; loader: () => Promise<void>; newDocument: Document };
  drop();
  carrying = false;
  leaving = '';
  if (!('startViewTransition' in document) || prefersReducedMotion()) return;
  const to = slugOf(ev.to.pathname);
  const from = slugOf(ev.from.pathname);
  if (!to && !from) return;

  const frame = to ? frameFor(ev.sourceElement) : document.querySelector<HTMLElement>(MAIN);
  if (!inView(frame)) return;
  if (!to) {
    // Going back only carries when the next page hangs this photograph.
    leaving = from;
    if (!/^\/($|photography\/?$|photography\/archive\/?$)/.test(ev.to.pathname)) return;
  }
  held = frame;
  held.style.viewTransitionName = 'carried';
  carrying = true;
  document.documentElement.classList.add('is-carrying');
  if (to) {
    const load = ev.loader;
    ev.loader = async () => { await load(); await readyPicture(ev.newDocument); };
  }
});

document.addEventListener('astro:before-swap', (e) => {
  if (!carrying) return;
  const ev = e as Event & { newDocument: Document; viewTransition?: ViewTransition };
  ev.newDocument.documentElement.classList.add('is-carrying');
  ev.newDocument.querySelector(MAIN)?.setAttribute('data-carried', '');
  ev.viewTransition?.finished.finally(() => { carrying = false; drop(); });
});

document.addEventListener('astro:after-swap', () => {
  if (!carrying) return;
  held = null;
  if (!leaving) return;
  const slug = leaving;
  // After the gallery has had its turn: bring the wall to the photograph,
  // the same place the gallery settles on, then let the frame land there.
  queueMicrotask(() => {
    const links = document.querySelectorAll<HTMLAnchorElement>(`a[href="/photography/${CSS.escape(slug)}/"]`);
    const tile = Array.from(links).find((a) => a.classList.contains('gallery-item')) ?? links[0];
    const img = tile?.querySelector<HTMLImageElement>('img');
    if (!img) return;
    const r = img.getBoundingClientRect();
    if (tile.classList.contains('gallery-item') && (r.top < 0 || r.bottom > innerHeight)) {
      const y = Math.max(0, Math.round(scrollY + r.top - Math.max(96, (innerHeight - r.height) / 2)));
      window.scrollTo({ top: y, behavior: 'instant' });
    }
    const now = img.getBoundingClientRect();
    if (now.bottom > 0 && now.top < innerHeight && now.right > 0 && now.left < innerWidth) img.setAttribute('data-carried', '');
  });
});
