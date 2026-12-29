// The opening of Home. Every photograph comes up out of black by its own light:
// a lamp from its middle, a cloud from its brightest edge, and the dark around
// them last. Nothing is added to a photograph: each point is either shown as it
// was printed or held back. Scrolling rolls them through; pointing at a name
// brings its photograph at once, and letting go gives the page back.
import { prefersReducedMotion } from '../lib/motion';
import { byLight, clamp, lie, soft, type Box, type Lit } from './by-light';

const STAY = 0.5;
const RISE = 2800;

/** How much of each of `n` photographs shows at `p` (0 to 1), each from 0 (black) to 1 (whole). */
export function shown(p: number, n: number): number[] {
  const x = clamp(p) * (n - 1 + STAY);
  const k = Math.min(n - 1, Math.floor(x));
  const t = k === n - 1 ? 0 : clamp((x - k - STAY) / (1 - STAY));
  return Array.from({ length: n }, (_, i) => (i === k ? 1 - soft(t / 0.85) : i === k + 1 ? soft((t - 0.15) / 0.85) : 0));
}

function init(): void {
  const root = document.querySelector<HTMLElement>('[data-stage]');
  if (!root || root.dataset.init) return;
  root.dataset.init = '1';
  const hourImg = document.getElementById('hour-img') as HTMLImageElement;
  // Without the hour (public/js/hour.js did not come) the photograph in the markup stands in.
  hourImg.dataset.set ??= '';
  const ready = () => root.classList.add('is-ready');
  if (hourImg.complete && hourImg.naturalWidth) ready();
  else { hourImg.addEventListener('load', ready, { once: true }); setTimeout(ready, 4000); }
  const plain = () => root.classList.add('is-plain');
  if (prefersReducedMotion()) return plain();
  const canvas = root.querySelector('canvas')!;
  const paint = byLight(canvas);
  if (!paint) return plain();

  const done = new AbortController();
  const { signal } = done;
  const pin = root.querySelector<HTMLElement>('.stage__pin')!;
  const says = root.querySelector<HTMLElement>('[data-says]')!;
  const links = [...root.querySelectorAll<HTMLAnchorElement>('.stage__index a')];
  const hour = hourImg.dataset.set;
  // A body whose cover is already showing as the hour is not rolled through twice.
  const photos = [...root.querySelectorAll<HTMLElement>('.stage__pic')]
    .map((el, i) => ({ img: el.querySelector('img')!, link: links[i], file: el.dataset.file!, box: [0, 0, 0, 0] as Box, lit: null as Lit | null, cur: 0, src: '' }))
    .filter((p, i) => i === 0 || p.file !== hour);
  const n = photos.length;
  root.style.setProperty('--n', String(n - 1));
  root.classList.add('is-followed');

  let raf = 0, begun = 0, last = 0, up = 0, lit = 0, pick = -1, sized = false;
  // Whole once it rests, after moving with fewer points on a slow computer.
  let rested = false;
  const place = (p: (typeof photos)[number]) => { p.box = lie(p.img, canvas.width, canvas.height); };
  const upload = (p: (typeof photos)[number]) => {
    if (!p.img.complete || !p.img.naturalWidth || p.src === p.img.currentSrc) return;
    p.src = p.img.currentSrc;
    p.lit = paint.load(p.img, p.lit?.tex);
    place(p);
  };
  const light = (k: number) => {
    if (k === lit) return;
    lit = k;
    photos.forEach((p, i) => p.link.classList.toggle('is-lit', i === k));
    says.classList.add('is-turning');
    setTimeout(() => { says.textContent = photos[lit].link.dataset.say!; says.classList.remove('is-turning'); }, 250);
  };
  const frame = (time: number) => {
    raf = 0;
    const gap = time - (last || time), dt = Math.min(64, gap);
    if (paint.tooSlow(gap)) sized = false;
    if (!sized) measure();
    last = time;
    const r = root.getBoundingClientRect();
    if (r.bottom < 0) { last = 0; return; }
    const goal = pick >= 0 ? photos.map((_, i) => (i === pick ? 1 : 0)) : shown(-r.top / Math.max(1, r.height - innerHeight), n);
    light(goal.indexOf(Math.max(...goal)));
    photos.forEach((p, i) => { if (goal[i] > 0 || (up > 0 && i <= lit + 1)) { p.img.loading = 'eager'; upload(p); } });
    // The first comes up by itself; the last goes down as the page leaves it.
    if (photos[0].lit && up < 1) { begun ||= time; up = clamp((time - begun) / RISE); }
    const ease = 1 - Math.exp(-dt / (pick >= 0 ? 260 : 110));
    let still = up === 1;
    const down = 1 - soft((innerHeight - r.bottom) / (innerHeight * 0.7));
    paint.dark();
    photos.forEach((p, i) => {
      // One that has not arrived holds the last one where it is.
      p.cur += (goal[i] - p.cur) * (p.lit ? ease : 0);
      if (Math.abs(goal[i] - p.cur) < 0.002) p.cur = p.lit ? goal[i] : 0;
      if (p.cur !== goal[i]) still = false;
      const part = p.cur * (i ? 1 : soft(up)) * down;
      if (p.lit && part > 0) paint.draw(p.lit, p.box, part);
    });
    if (rested === still || !paint.coarse()) { if (!still) kick(); else last = 0; return; }
    rested = still;
    sized = false;
    last = 0;
    kick();
  };
  const kick = () => { raf ||= requestAnimationFrame(frame); };
  const measure = () => {
    paint.size(pin.clientWidth, pin.clientHeight, rested);
    for (const p of photos) if (p.lit) place(p);
    sized = true;
  };

  const point = (k: number) => { pick = k; kick(); };
  photos.forEach((p, k) => {
    p.img.addEventListener('load', kick, { signal });
    if (matchMedia('(hover: hover)').matches) p.link.addEventListener('pointerenter', () => point(k), { signal });
    p.link.addEventListener('focus', () => { if (p.link.matches(':focus-visible')) point(k); }, { signal });
    p.link.addEventListener('blur', () => point(-1), { signal });
  });
  links[0].closest('ul')!.addEventListener('pointerleave', () => point(-1), { signal });
  addEventListener('scroll', () => { if (pick >= 0 && !links.some((a) => a.matches(':hover, :focus-visible'))) pick = -1; kick(); }, { passive: true, signal });
  const ro = new ResizeObserver(() => { sized = false; kick(); });
  ro.observe(pin);
  const stop = () => { done.abort(); ro.disconnect(); cancelAnimationFrame(raf); };
  canvas.addEventListener('webglcontextlost', () => { stop(); root.classList.remove('is-followed'); plain(); }, { signal });
  document.addEventListener('astro:before-swap', () => { stop(); paint.free(); }, { once: true });
  kick();
}

document.addEventListener('astro:page-load', init);
