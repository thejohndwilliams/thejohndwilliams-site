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

const root = document.querySelector<HTMLElement>('[data-summer]')!; // every Summer page opens on one
const canvas = root.querySelector('canvas')!;
const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper-rgb').split(',').map((v) => Number(v) / 255) as [number, number, number];
const paint = prefersReducedMotion() ? null : byLight(canvas, paper);
const links = [...root.querySelectorAll<HTMLAnchorElement>('.index a')];
const turns = [...root.querySelectorAll<HTMLElement>('[data-turns]')]; // the words that change with the photograph
const photos = [...root.querySelectorAll('img')].map((img, i) => ({ img, link: links[i] as HTMLAnchorElement | undefined, cur: 0, box: [0, 0, 0, 0] as Box, lit: null as Lit | null }));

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
    photos.forEach((p, i) => p.link?.classList.toggle('is-lit', i === k));
    root.classList.toggle('is-past', k > 0);
    turns.forEach((t) => t.classList.add('is-turning'));
    setTimeout(() => turns.forEach((t) => { t.textContent = photos[on].link!.dataset[t.dataset.turns!]!; t.classList.remove('is-turning'); }), 250);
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
    if (!p.link) return; // one photograph, no names to point at
    if (matchMedia('(hover: hover)').matches) p.link.addEventListener('pointerenter', () => { pick = k; kick(); });
    p.link.addEventListener('focus', () => { if (p.link!.matches(':focus-visible')) { pick = k; kick(); } });
    p.link.addEventListener('blur', () => { pick = -1; kick(); });
  });
  root.querySelector('.index')?.addEventListener('pointerleave', () => { pick = -1; kick(); });
  addEventListener('scroll', () => { pick = -1; kick(); }, { passive: true });
  new ResizeObserver(measure).observe(canvas);
}

// The photographs further down develop once, when they are reached, and are
// then the plain photograph. Without WebGL they are simply there.
if (paint) {
  const wait = (ms: number) => new Promise((go) => setTimeout(go, ms));
  const develop = async (img: HTMLImageElement, late: number) => {
    await Promise.race([img.decode().catch(() => {}), wait(4000)]);
    await wait(late);
    const over = document.createElement('canvas');
    over.setAttribute('aria-hidden', 'true');
    const tray = img.naturalWidth ? byLight(over, paper) : null;
    const done = () => { img.parentElement!.classList.remove('is-paper'); over.remove(); tray?.free(); };
    if (!tray) return done();
    img.after(over);
    tray.size(over.clientWidth, over.clientHeight);
    const lit = tray.load(img), box = lie(img, over.width, over.height);
    let from = 0;
    const step = (time: number) => {
      from ||= time;
      const t = clamp((time - from) / 2400);
      tray.dark();
      if (t > 0) tray.draw(lit, box, soft(t));
      if (t < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  };
  const seen = new IntersectionObserver((all) => all.filter((e) => e.isIntersecting).forEach((e, i) => { seen.unobserve(e.target); void develop(e.target as HTMLImageElement, i * 350); }), { threshold: 0.25 });
  document.querySelectorAll<HTMLImageElement>('[data-develop]').forEach((img) => { img.parentElement!.classList.add('is-paper'); seen.observe(img); });
}
