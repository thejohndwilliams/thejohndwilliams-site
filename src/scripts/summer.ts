// Summer's opening: Night's, turned over. Each photograph comes down onto the
// paper, shadows first. It goes back to blank paper before the next one comes:
// two bright photographs over each other are mud, where two dark ones are not.
import { prefersReducedMotion } from '../lib/motion';
import { byLight, clamp, lie, soft, type Box, type Lit } from './by-light';

const STAY = 0.5;
/** Which print is out at `p` (0 to 1) of the scroll, and how far: never two. */
function out(p: number, n: number): number[] {
  const x = clamp(p) * (n - 1 + STAY), k = Math.min(n - 1, Math.floor(x));
  const t = k === n - 1 ? 0 : clamp((x - k - STAY) / (1 - STAY));
  return Array.from({ length: n }, (_, i) => (i === k ? 1 - soft(t / 0.52) : i === k + 1 ? soft((t - 0.44) / 0.56) : 0));
}

const root = document.querySelector<HTMLElement>('[data-summer]')!;
const canvas = root.querySelector('canvas')!;
const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper-rgb').split(',').map((v) => Number(v) / 255) as [number, number, number];
const paint = prefersReducedMotion() ? null : byLight(canvas, paper);
const links = [...root.querySelectorAll<HTMLAnchorElement>('.index a')];
const say = root.querySelector<HTMLElement>('.say')!;
const photos = [...root.querySelectorAll('img')].map((img, i) => ({ img, link: links[i], cur: 0, box: [0, 0, 0, 0] as Box, lit: null as Lit | null }));

if (!paint) root.classList.add('is-plain');
else {
  root.classList.add('is-followed');
  let raf = 0, last = 0, up = 0, begun = 0, on = 0, pick = -1;
  const kick = () => { raf ||= requestAnimationFrame(frame); };
  const measure = () => {
    paint.size(canvas.clientWidth, canvas.clientHeight, true);
    photos.forEach((p) => { if (p.lit) p.box = lie(p.img, canvas.width, canvas.height); });
    kick();
  };
  const light = (k: number) => {
    if (k === on) return;
    on = k;
    photos.forEach((p, i) => p.link.classList.toggle('is-lit', i === k));
    say.classList.add('is-turning');
    setTimeout(() => { say.textContent = photos[on].link.dataset.say!; say.classList.remove('is-turning'); }, 250);
  };
  const frame = (time: number) => {
    raf = 0;
    const dt = Math.min(64, time - (last || time));
    last = time;
    const r = root.getBoundingClientRect();
    if (r.bottom < 0) { last = 0; return; }
    const goal = pick >= 0 ? photos.map((_, i) => Number(i === pick)) : out(-r.top / Math.max(1, r.height - innerHeight), photos.length);
    const most = Math.max(...goal);
    if (most > 0.02) light(goal.indexOf(most));
    if (photos[0].lit && up < 1) { begun ||= time; up = clamp((time - begun) / 3200); }
    const ease = 1 - Math.exp(-dt / (pick >= 0 ? 260 : 110));
    let still = up === 1;
    paint.dark();
    photos.forEach((p, i) => {
      if (!p.lit && p.img.complete && p.img.naturalWidth) { p.lit = paint.load(p.img); p.box = lie(p.img, canvas.width, canvas.height); }
      const wait = goal[i] > p.cur && photos.some((q) => q !== p && q.cur > 0.14);
      p.cur += (goal[i] - p.cur) * (p.lit && !wait ? ease : 0);
      if (!wait && Math.abs(goal[i] - p.cur) < 0.002) p.cur = goal[i]; else still = false;
      const part = p.cur * (i ? 1 : soft(up));
      if (p.lit && part > 0) paint.draw(p.lit, p.box, part);
    });
    if (still) last = 0; else kick();
  };
  photos.forEach((p, k) => {
    p.img.addEventListener('load', kick);
    if (matchMedia('(hover: hover)').matches) p.link.addEventListener('pointerenter', () => { pick = k; kick(); });
    p.link.addEventListener('focus', () => { if (p.link.matches(':focus-visible')) { pick = k; kick(); } });
    p.link.addEventListener('blur', () => { pick = -1; kick(); });
  });
  root.querySelector('.index')!.addEventListener('pointerleave', () => { pick = -1; kick(); });
  addEventListener('scroll', () => { pick = -1; kick(); }, { passive: true });
  new ResizeObserver(measure).observe(canvas);
}
