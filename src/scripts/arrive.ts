// A photograph arrives by its own light: the highlights first, then the middle
// tones, then the shadows, the way a print comes up. The same veil of black as
// hold-light.ts, lifted once from the top of the scale to the bottom, and then
// removed. The photograph under it is never touched.
import { lightnessMap } from '../utils/zones';

const SIDE = 520;
const LAST = 2000;
/** L* units over which one tone gives way to the next. */
const SPAN = 42;

/** Opacity of the veil for each half unit of L*, `t` from 0 (black) to 1 (gone). */
export function arrivalTones(t: number): Uint32Array {
  const tones = new Uint32Array(201);
  const from = 100 - t * (100 + SPAN);
  for (let k = 0; k <= 200; k += 1) {
    const x = Math.min(1, Math.max(0, (k / 2 - from) / SPAN));
    tones[k] = Math.round((1 - x * x * (3 - 2 * x)) * 255) << 24;
  }
  return tones;
}

/** Lay the veil over a loaded photograph. Call the result to let it arrive. */
export function veil(img: HTMLImageElement): (() => Promise<void>) | null {
  if (!img.naturalWidth) return null;
  const k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.className = 'arrival';
  c.setAttribute('aria-hidden', 'true');
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    const map = lightnessMap(ctx.getImageData(0, 0, w, h).data);
    const out = ctx.createImageData(w, h);
    const words = new Uint32Array(out.data.buffer);
    const paint = (t: number) => {
      const tones = arrivalTones(t);
      for (let i = 0; i < map.length; i += 1) words[i] = tones[map[i]];
      ctx.putImageData(out, 0, 0);
    };
    paint(0);
    (img.closest('picture') ?? img).after(c);
    return () => new Promise<void>((done) => {
      let start = 0;
      const step = (now: number) => {
        start ||= now;
        const p = Math.min(1, (now - start) / LAST);
        if (p >= 1 || !c.isConnected) { c.remove(); done(); return; }
        paint(1 - (1 - p) ** 1.7);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  } catch {
    c.remove();
    return null;
  }
}
