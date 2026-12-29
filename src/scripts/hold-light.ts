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
// The loop stops as soon as the picture is at rest.
//
// Nothing tells the visitor to press. A ring stands where the photograph is
// brightest, the mark of a spot meter. Once a visit it presses itself, and the
// picture answers; after the visitor has done it, the ring does not come back
// (John, 2026-12-28: "a simpler visual ... icon, symbol").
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
/** From here up the highlights are lifted together. */
const HIGH = 7;
/** The shortest a light stays up, so a click or a tap shows something. */
const GLANCE = 900;
/** How long the ring holds when it presses itself. */
const LESSON = 1500;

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
  up: boolean;
  since: number;
};

let abort: AbortController | null = null;
let held: Held | null = null;
let raf = 0;
let last = 0;
let falling = 0;
const measured = new WeakMap<HTMLImageElement, { src: string; m: Measure }>();
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const wait = (ms: number) => new Promise<void>((done) => { window.setTimeout(done, ms); });
const visit = {
  has(key: string): boolean { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } },
  set(key: string): void { try { sessionStorage.setItem(key, '1'); } catch { /* a private window: the ring returns */ } },
};
const KNOWN = 'jw-light-known';
const TAUGHT = 'jw-light-taught';

/** The part of the file that a cropped photograph shows, as fractions of it. */
export function shownPart(natural: number, box: number, px = 0.5, py = 0.5): { x: number; y: number; w: number; h: number } {
  const w = Math.min(1, box / natural);
  const h = Math.min(1, natural / box);
  return { x: (1 - w) * px, y: (1 - h) * py, w, h };
}

function shown(img: HTMLImageElement) {
  const cs = getComputedStyle(img);
  if (cs.objectFit !== 'cover' || !img.naturalWidth || !img.offsetHeight) return { x: 0, y: 0, w: 1, h: 1 };
  const [px, py] = cs.objectPosition.split(' ').map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
  return shownPart(img.naturalWidth / img.naturalHeight, img.offsetWidth / img.offsetHeight, px, py);
}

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

/** One black pixel per half unit of L*, with the opacity the veil has there.
 *  `up` keeps every tone above the zone as well: from Zone VII the highlights
 *  are one light, and lifting a single step of it only punches holes in it. */
export function veilTones(centre: number, down: number, up = false): Uint32Array {
  const tones = new Uint32Array(201);
  for (let k = 0; k <= 200; k += 1) {
    const past = Math.max(0, (up ? centre - k / 2 : Math.abs(k / 2 - centre)) - 5);
    const t = Math.max(0, 1 - past / SOFT);
    const clear = t * t * (3 - 2 * t);
    tones[k] = Math.round((1 - TRACE) * (1 - clear) * down * 255) << 24;
  }
  return tones;
}

function paint(h: Held): void {
  const tones = veilTones(h.at, h.down, h.up);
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
  const cs = getComputedStyle(img);
  if (cs.objectFit === 'cover') { veil.style.objectFit = 'cover'; veil.style.objectPosition = cs.objectPosition; }
}

/** The measured shares, from the bar where there is one. */
function sharesOf(h: Held): number[] {
  if (!h.bar) return h.m.shares;
  const out = new Array<number>(11).fill(0);
  h.bar.querySelectorAll<HTMLElement>('[data-zone]').forEach((s) => { out[Number(s.dataset.zone)] = Number(s.dataset.share); });
  return out;
}
function topOf(h: Held): number {
  if (!h.up) return h.zone;
  const all = sharesOf(h);
  for (let z = 10; z > h.zone; z -= 1) if (all[z] > 0) return z;
  return h.zone;
}
function shareFrom(h: Held): number {
  return sharesOf(h).slice(h.zone, topOf(h) + 1).reduce((a, b) => a + b, 0);
}

function say(h: Held): void {
  const share = shareFrom(h);
  const size = `${share >= 0.01 ? pct(share) : 'under 1%'} of the frame`;
  const top = topOf(h);
  if (h.read) h.read.textContent = `${top > h.zone ? `Zones ${ROMAN[h.zone]} to ${ROMAN[top]}` : `Zone ${ROMAN[h.zone]}`}, ${size}`;
  h.bar?.classList.add('is-held');
  h.bar?.querySelectorAll<HTMLElement>('[data-zone]').forEach((s) => {
    const z = Number(s.dataset.zone);
    s.classList.toggle('is-lit', z >= h.zone && z <= top);
  });
  h.bar?.setAttribute('aria-valuenow', String(h.zone));
  h.bar?.setAttribute('aria-valuetext', `Zone ${ROMAN[h.zone]}, ${ZONE_NAME[h.zone].toLowerCase()}, ${size}`);
}

function lift(img: HTMLImageElement, zone: number, up = false): boolean {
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
      at: zone * 10, to: zone * 10, down: 0, open: true, zone, up, since: performance.now(),
    };
    (img.closest('picture') ?? img).after(veil);
    img.dataset.held = '';
    place(held);
  }
  window.clearTimeout(falling);
  if (!held.open) held.since = performance.now();
  held.open = true;
  held.up = up;
  held.zone = zone;
  held.to = zone * 10;
  say(held);
  run();
  return true;
}

function letGo(): void {
  const h = held;
  if (!h || !h.open) return;
  window.clearTimeout(falling);
  const left = GLANCE - (performance.now() - h.since);
  if (left > 0) { falling = window.setTimeout(letGo, left); return; }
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
    const part = shown(img);
    const zone = zoneAt(m, part.x + ((e.clientX - r.left) / r.width) * part.w, part.y + ((e.clientY - r.top) / r.height) * part.h);
    if (lift(img, zone, zone >= HIGH)) learned();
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
    if (by === 'touch' && !onRing(e)) {
      timer = window.setTimeout(() => { timer = 0; under({ clientX: from.x, clientY: from.y }); }, REST);
    } else {
      if (by !== 'touch') img.setPointerCapture(pointer);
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
    img.addEventListener(type, (e) => {
      if (e.pointerId !== pointer) return;
      // A tap that never became a hold still shows the light for a moment.
      if (type === 'pointerup' && timer && img.id !== 'lightbox-img') under(e);
      end();
    }, { signal });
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

/* The ring. */
let ring: { el: HTMLButtonElement; img: HTMLImageElement; x: number; y: number } | null = null;

function onRing(e: PointerEvent): boolean {
  if (!ring) return false;
  const r = ring.el.getBoundingClientRect();
  return Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < 34;
}

/** The visitor has pressed a photograph: the ring has done its work. */
function learned(): void {
  visit.set(KNOWN);
  const el = ring?.el;
  ring = null;
  if (!el) return;
  el.classList.add('is-done');
  window.setTimeout(() => el.remove(), 700);
}

/** A bright, calm place in the part on screen, clear of its edges and its
 *  title, and whether the ground there is light enough to need a dark ring. */
function spot(img: HTMLImageElement): { x: number; y: number; pale: boolean } | null {
  const part = shown(img);
  const W = Math.max(24, Math.round(64 / part.w));
  const H = Math.max(8, Math.round((W * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(img, 0, 0, W, H);
    const map = lightnessMap(ctx.getImageData(0, 0, W, H).data);
    const around = (x: number, y: number) => {
      let sum = 0, sq = 0, k = 0;
      for (let j = Math.max(0, y - 2); j <= Math.min(H - 1, y + 2); j += 1) for (let i = Math.max(0, x - 2); i <= Math.min(W - 1, x + 2); i += 1) { const v = map[j * W + i] / 2; sum += v; sq += v * v; k += 1; }
      const mean = sum / k;
      return { mean, busy: Math.sqrt(Math.max(0, sq / k - mean * mean)) };
    };
    const low = img.closest('.opening') ? 0.6 : 0.86;
    let best = { x: 0, y: 0, v: -Infinity, mean: 0 };
    for (let y = 0; y < H; y += 1) {
      const fy = ((y + 0.5) / H - part.y) / part.h;
      if (fy < 0.18 || fy > low) continue;
      for (let x = 0; x < W; x += 1) {
        const fx = ((x + 0.5) / W - part.x) / part.w;
        if (fx < 0.14 || fx > 0.86) continue;
        const { mean, busy } = around(x, y);
        const v = mean - 1.4 * busy;
        if (v > best.v) best = { x: fx, y: fy, v, mean };
      }
    }
    if (best.v === -Infinity) return null;
    return { x: best.x, y: best.y, pale: best.mean > 58 };
  } catch {
    return null;
  }
}

/** The highest zone above which at least a twentieth of the part on screen lies. */
export function lessonZone(m: { w: number; h: number; map: Uint8Array }, part: { x: number; y: number; w: number; h: number }): number {
  const count = new Array<number>(11).fill(0);
  let all = 0;
  for (let y = Math.floor(part.y * m.h); y < Math.floor((part.y + part.h) * m.h); y += 2) {
    for (let x = Math.floor(part.x * m.w); x < Math.floor((part.x + part.w) * m.w); x += 2) { count[zoneOf(m.map[y * m.w + x] / 2)] += 1; all += 1; }
  }
  let above = 0;
  for (let z = 10; z > 1; z -= 1) { above += count[z]; if (above >= all * 0.05) return z; }
  return 1;
}

function placeRing(): void {
  if (!ring) return;
  const { el, img, x, y } = ring;
  el.style.left = `${img.offsetLeft + x * img.offsetWidth}px`;
  el.style.top = `${img.offsetTop + y * img.offsetHeight}px`;
}

async function invite(img: HTMLImageElement, signal: AbortSignal): Promise<void> {
  if (visit.has(KNOWN)) return;
  // The photograph arrives first: loaded, unfrosted, at its hour, looked at.
  const arriving = () => !img.complete || !img.naturalWidth || document.hidden;
  for (let i = 0; i < 60 && arriving(); i += 1) { await wait(300); if (signal.aborted) return; }
  await wait(1100);
  if (signal.aborted || visit.has(KNOWN) || arriving() || !img.offsetParent) return;
  const at = spot(img);
  if (!at) return;
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `light-ring${at.pale ? ' is-dark' : ''}`;
  el.setAttribute('aria-label', 'Show the light in this photograph');
  (img.closest('picture') ?? img).after(el);
  ring = { el, img, x: at.x, y: at.y };
  placeRing();
  const press = async (): Promise<void> => {
    const m = measure(img);
    if (!m || held?.open) return;
    el.classList.add('is-pressed');
    // The light of the part on screen: the highest zone from which there is
    // enough to be seen from across the room.
    lift(img, lessonZone(m, shown(img)), true);
    const mine = held;
    await wait(LESSON);
    el.classList.remove('is-pressed');
    if (ring?.el === el && held === mine) letGo();
  };
  el.addEventListener('click', () => { void press(); }, { signal });
  if (visit.has(TAUGHT) || still()) return;
  await wait(1500);
  const r = img.getBoundingClientRect();
  const seen = Math.min(innerHeight, r.bottom) - Math.max(0, r.top);
  if (signal.aborted || ring?.el !== el || document.hidden || seen < Math.min(innerHeight, r.height) * 0.6) return;
  visit.set(TAUGHT);
  await press();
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

function drop(): void {
  window.clearTimeout(falling);
  if (held) clear(held);
  ring?.el.remove();
  ring = null;
}

function init(): void {
  abort?.abort();
  abort = null;
  drop();
  const imgs = document.querySelectorAll<HTMLImageElement>('img[data-hold-light]');
  if (!imgs.length) return;
  abort = new AbortController();
  const { signal } = abort;
  imgs.forEach((img) => bindPhotograph(img, signal));
  const bar = document.querySelector<HTMLElement>('[data-hold-bar]');
  const print = document.querySelector<HTMLImageElement>('.print img[data-hold-light]');
  if (bar && print) bindBar(bar, print, signal);
  window.addEventListener('resize', () => { if (held) place(held); placeRing(); }, { signal });
  // An opening comes up by its own light (rise.ts), so the lesson waits for a
  // photograph's own page. Holding works on both.
  const lead = document.querySelector<HTMLImageElement>('.print img[data-hold-light]');
  if (lead) void invite(lead, signal);
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => {
  drop();
  abort?.abort();
  abort = null;
});
