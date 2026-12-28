// Hold a photograph and its light separates inside the frame (2026-12-28).
//
// Press anywhere on a photograph marked [data-hold-light]: the tone under the
// hand stays and every other tone falls to a trace of itself. Move, and the
// light moves through the frame. Let go, and the photograph returns.
//
// The photograph is never altered or redrawn. A veil of black is laid over it,
// clear where the chosen zone is and dark elsewhere, so the pixels a visitor
// sees through it are the photograph's own, at its own size and gamut.
//
// The measured bar beneath a print is the same control from the other side:
// point at a tone, or walk it with the arrow keys, and the picture answers.
//
// Zones and their edges are the ones /measured-light/ uses (utils/zones.ts).
// Nothing is loaded and nothing runs until a photograph is held; the loop
// stops as soon as the picture is at rest.
import { ROMAN, ZONE_NAME, lightnessMap, zoneOf, pct } from '../utils/zones';

/** How much of the picture stays outside the chosen zone. */
const TRACE = 0.06;
/** L* units over which a zone's edge gives way, so it follows the light. */
const SOFT = 6;
/** The longest side the veil is measured at. It is scaled to the picture. */
const SIDE = 1100;
/** A finger rests this long before it is a hold and not a scroll. */
const REST = 200;
/** A zone smaller than this share of the frame is not a light to stand on. */
const FOUND = 0.004;

type Measure = { w: number; h: number; map: Uint8Array; shares: number[] };
type Held = {
  img: HTMLImageElement;
  veil: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  out: ImageData;
  words: Uint32Array;
  m: Measure;
  bar: HTMLElement | null;
  read: HTMLElement | null;
  rest: string;
  /** Where the light is, where it is going (L*), and how far the veil is down. */
  at: number;
  to: number;
  down: number;
  open: boolean;
  zone: number;
};

let abort: AbortController | null = null;
let held: Held | null = null;
let raf = 0;
let last = 0;
const measured = new WeakMap<HTMLImageElement, { src: string; m: Measure }>();
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function measure(img: HTMLImageElement): Measure | null {
  const known = measured.get(img);
  if (known && known.src === img.currentSrc) return known.m;
  if (!img.complete || !img.naturalWidth) return null;
  const k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(img, 0, 0, w, h);
    const map = lightnessMap(ctx.getImageData(0, 0, w, h).data);
    const shares = new Array<number>(11).fill(0);
    for (const v of map) shares[zoneOf(v / 2)] += 1 / map.length;
    // A compressed sky is made of small flat blocks nobody sees until a zone
    // edge runs through them. Where the picture is smooth, take the smoothed
    // tone; where it has an edge, keep the edge.
    const s = document.createElement('canvas');
    s.width = Math.max(1, Math.round(w / 12));
    s.height = Math.max(1, Math.round(h / 12));
    const soft = s.getContext('2d');
    if (soft) {
      soft.imageSmoothingQuality = 'high';
      soft.drawImage(img, 0, 0, s.width, s.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(s, 0, 0, w, h);
      const calm = lightnessMap(ctx.getImageData(0, 0, w, h).data);
      for (let i = 0; i < map.length; i += 1) if (Math.abs(map[i] - calm[i]) < 7) map[i] = calm[i];
    }
    const m = { w, h, map, shares };
    measured.set(img, { src: img.currentSrc, m });
    return m;
  } catch {
    return null;
  }
}

/** The zone under a point. The dark holds no light of its own to follow, so a
 *  hand on black is given the brightest light the frame has. */
function zoneAt(m: Measure, fx: number, fy: number): number {
  const x = Math.min(m.w - 1, Math.max(0, Math.floor(fx * m.w)));
  const y = Math.min(m.h - 1, Math.max(0, Math.floor(fy * m.h)));
  // The middle of a small neighbourhood, so one grain does not decide.
  const near: number[] = [];
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const px = x + dx, py = y + dy;
      if (px >= 0 && py >= 0 && px < m.w && py < m.h) near.push(m.map[py * m.w + px]);
    }
  }
  near.sort((a, b) => a - b);
  const zone = zoneOf(near[near.length >> 1] / 2);
  return zone > 1 ? zone : brightest(m.shares);
}

export function brightest(shares: number[]): number {
  for (let z = shares.length - 1; z > 0; z -= 1) if (shares[z] >= FOUND) return z;
  return 0;
}

/** One black pixel per half unit of L*, with the opacity the veil has there. */
export function veilTones(centre: number, down: number): Uint32Array {
  const tones = new Uint32Array(201);
  for (let k = 0; k <= 200; k += 1) {
    const past = Math.max(0, Math.abs(k / 2 - centre) - 5);
    const t = Math.max(0, 1 - past / SOFT);
    const clear = t * t * (3 - 2 * t);
    tones[k] = Math.round((1 - TRACE) * (1 - clear) * down * 255) << 24;
  }
  return tones;
}

function paint(h: Held): void {
  const tones = veilTones(h.at, h.down);
  const { map } = h.m;
  const px = h.words;
  for (let i = 0; i < map.length; i += 1) px[i] = tones[map[i]];
  h.ctx.putImageData(h.out, 0, 0);
}

function clear(h: Held): void {
  h.veil.remove();
  delete h.img.dataset.held;
  if (held === h) held = null;
}

function step(now: number): void {
  const h = held;
  raf = 0;
  if (!h) return;
  const dt = Math.min(48, now - last || 16);
  last = now;
  const jump = still();
  const ease = (from: number, to: number, tau: number) => (jump || Math.abs(to - from) < 0.004 ? to : to + (from - to) * Math.exp(-dt / tau));
  h.at = ease(h.at, h.to, 90);
  h.down = ease(h.down, h.open ? 1 : 0, h.open ? 130 : 210);
  paint(h);
  if (!h.open && h.down < 0.01) { clear(h); return; }
  if (h.at !== h.to || h.down !== (h.open ? 1 : 0)) raf = requestAnimationFrame(step);
}

function run(): void {
  if (!raf) { last = 0; raf = requestAnimationFrame(step); }
}

function place(h: Held): void {
  const { img, veil } = h;
  veil.style.left = `${img.offsetLeft}px`;
  veil.style.top = `${img.offsetTop}px`;
  veil.style.width = `${img.offsetWidth}px`;
  veil.style.height = `${img.offsetHeight}px`;
}

function say(h: Held): void {
  const seg = h.bar?.querySelector<HTMLElement>(`[data-zone="${h.zone}"]`);
  const share = seg ? Number(seg.dataset.share) : h.m.shares[h.zone];
  const size = `${share >= 0.01 ? pct(share) : 'under 1%'} of the frame`;
  if (h.read) h.read.textContent = `Zone ${ROMAN[h.zone]}, ${size}`;
  h.bar?.classList.add('is-held');
  h.bar?.querySelectorAll('.is-lit').forEach((s) => s.classList.remove('is-lit'));
  seg?.classList.add('is-lit');
  h.bar?.setAttribute('aria-valuenow', String(h.zone));
  h.bar?.setAttribute('aria-valuetext', `Zone ${ROMAN[h.zone]}, ${ZONE_NAME[h.zone].toLowerCase()}, ${size}`);
}

function lift(img: HTMLImageElement, zone: number): boolean {
  if (held && held.img !== img) clear(held);
  if (!held) {
    const m = measure(img);
    if (!m || !img.offsetParent) return false;
    const veil = document.createElement('canvas');
    veil.className = 'hold-veil';
    veil.setAttribute('aria-hidden', 'true');
    veil.width = m.w;
    veil.height = m.h;
    const ctx = veil.getContext('2d');
    if (!ctx) return false;
    const out = ctx.createImageData(m.w, m.h);
    const bar = document.querySelector<HTMLElement>('[data-hold-bar]');
    const read = document.querySelector<HTMLElement>(img.dataset.holdRead || '[data-hold-says]');
    held = {
      img, veil, ctx, out, words: new Uint32Array(out.data.buffer), m,
      bar: img.id === 'lightbox-img' ? null : bar,
      read, rest: read?.textContent ?? '',
      at: zone * 10, to: zone * 10, down: 0, open: true, zone,
    };
    (img.closest('picture') ?? img).after(veil);
    img.dataset.held = '';
    place(held);
  }
  held.open = true;
  held.zone = zone;
  held.to = zone * 10;
  say(held);
  run();
  return true;
}

function letGo(): void {
  const h = held;
  if (!h || !h.open) return;
  h.open = false;
  if (h.read) h.read.textContent = h.rest;
  h.bar?.classList.remove('is-held');
  h.bar?.querySelectorAll('.is-lit').forEach((s) => s.classList.remove('is-lit'));
  run();
}

/** A press on the photograph itself. */
function bindPhotograph(img: HTMLImageElement, signal: AbortSignal): void {
  let pointer = -1;
  let timer = 0;
  let from = { x: 0, y: 0 };
  let by = '';

  const under = (e: { clientX: number; clientY: number }): void => {
    const m = measure(img);
    if (!m) return;
    const r = img.getBoundingClientRect();
    lift(img, zoneAt(m, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
  };
  const end = (): void => {
    window.clearTimeout(timer);
    timer = 0;
    if (pointer < 0) return;
    pointer = -1;
    letGo();
  };

  img.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) { end(); return; }
    pointer = e.pointerId;
    by = e.pointerType;
    from = { x: e.clientX, y: e.clientY };
    if (by === 'touch') {
      timer = window.setTimeout(() => { timer = 0; under({ clientX: from.x, clientY: from.y }); }, REST);
    } else {
      img.setPointerCapture(pointer);
      under(e);
    }
  }, { signal });
  img.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    if (timer) {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 9) end();
      return;
    }
    under(e);
  }, { signal });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    img.addEventListener(type, (e) => { if (e.pointerId === pointer) end(); }, { signal });
  }
  // While the light is held a moving finger moves the light, not the page.
  img.addEventListener('touchmove', (e) => {
    if ('held' in img.dataset && held?.open && e.cancelable) e.preventDefault();
  }, { passive: false, signal });
  // A long press is the gesture here, so it does not also open a menu. The
  // right button still does.
  img.addEventListener('contextmenu', (e) => { if (by === 'touch' && pointer >= 0) e.preventDefault(); }, { signal });
  img.addEventListener('dragstart', (e) => e.preventDefault(), { signal });
  window.addEventListener('blur', end, { signal });
}

/** The measured bar beneath a print, as the same control. */
function bindBar(bar: HTMLElement, img: HTMLImageElement, signal: AbortSignal): void {
  const segs = Array.from(bar.querySelectorAll<HTMLElement>('[data-zone]'));
  const zones = segs.map((s) => Number(s.dataset.zone));
  if (!zones.length) return;
  const share = (z: number) => Number(segs[zones.indexOf(z)].dataset.share);
  let zone = zones.reduce((a, z) => (z > 0 && share(z) >= FOUND ? z : a), zones[0]);
  bar.setAttribute('role', 'slider');
  bar.setAttribute('aria-label', 'Light in this photograph');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '10');
  bar.setAttribute('aria-valuenow', String(zone));
  bar.setAttribute('aria-valuetext', `Zone ${ROMAN[zone]}, ${ZONE_NAME[zone].toLowerCase()}`);
  bar.tabIndex = 0;

  const pick = (e: PointerEvent): void => {
    const r = bar.getBoundingClientRect();
    const x = Math.min(r.right - 1, Math.max(r.left, e.clientX));
    const seg = segs.find((s) => { const b = s.getBoundingClientRect(); return x >= b.left && x < b.right; });
    if (!seg) return;
    zone = Number(seg.dataset.zone);
    lift(img, zone);
  };
  bar.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') pick(e); }, { signal });
  bar.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || held?.open) pick(e); }, { signal });
  for (const type of ['pointerleave', 'pointerup', 'pointercancel'] as const) {
    bar.addEventListener(type, (e) => { if (type === 'pointerleave' || e.pointerType !== 'mouse') letGo(); }, { signal });
  }
  bar.addEventListener('blur', letGo, { signal });
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && held?.open) { e.stopPropagation(); letGo(); return; }
    const i = zones.indexOf(zone);
    const next = {
      ArrowLeft: held?.open ? i - 1 : i, ArrowDown: held?.open ? i - 1 : i,
      ArrowRight: held?.open ? i + 1 : i, ArrowUp: held?.open ? i + 1 : i,
      Home: 0, End: zones.length - 1, Enter: i, ' ': i,
    }[e.key];
    if (next === undefined) return;
    // The page walks the archive with the same arrows; the bar has them first.
    e.preventDefault();
    e.stopPropagation();
    zone = zones[Math.min(zones.length - 1, Math.max(0, next))];
    lift(img, zone);
  }, { signal });
}

function init(): void {
  abort?.abort();
  abort = null;
  if (held) clear(held);
  const imgs = document.querySelectorAll<HTMLImageElement>('img[data-hold-light]');
  if (!imgs.length) return;
  abort = new AbortController();
  const { signal } = abort;
  imgs.forEach((img) => bindPhotograph(img, signal));
  const bar = document.querySelector<HTMLElement>('[data-hold-bar]');
  const print = document.querySelector<HTMLImageElement>('.print img[data-hold-light]');
  if (bar && print) bindBar(bar, print, signal);
  document.querySelector('[data-hold-says]')?.classList.add('is-ready');
  window.addEventListener('resize', () => { if (held) place(held); }, { signal });
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => {
  if (held) clear(held);
  abort?.abort();
  abort = null;
});
