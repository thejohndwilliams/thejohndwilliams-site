// Every opening comes up once by its own light, as Home does, and is then the
// plain photograph: the canvas is taken away, so nothing runs afterwards.
// Without script, without WebGL or with less motion asked for, the photograph
// is simply there (`.opening__dark` in global.css).
import { prefersReducedMotion } from '../lib/motion';
import { byLight, clamp, lie, soft } from './by-light';

const RISE = 2200;

async function init(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('.opening__dark');
  if (!canvas || canvas.dataset.init) return;
  canvas.dataset.init = '1';
  const img = canvas.parentElement!.querySelector('img')!;
  // Someone sent to a place further down the page is not kept at the top.
  if (prefersReducedMotion() || location.hash || scrollY > innerHeight / 2) return canvas.remove();
  const done = new AbortController();
  const { signal } = done;
  let raf = 0, light: ReturnType<typeof byLight> = null;
  const end = () => { done.abort(); cancelAnimationFrame(raf); canvas.remove(); light?.free(); };
  document.addEventListener('astro:before-swap', end, { signal });
  canvas.addEventListener('webglcontextlost', end, { signal });
  try { await img.decode(); } catch { return end(); }
  // The page is shown first; setting up the drawing waits for the next frame.
  await new Promise((go) => requestAnimationFrame(() => setTimeout(go)));
  if (signal.aborted) return;
  const paint = light = byLight(canvas);
  if (!paint) return void canvas.classList.add('is-leaving');
  const lit = paint.load(img);
  const size = () => paint.size(canvas.clientWidth, canvas.clientHeight);
  addEventListener('resize', size, { signal });
  size();
  canvas.classList.add('is-rising');
  let begun = 0, last = 0;
  const frame = (time: number) => {
    begun ||= time;
    if (paint.tooSlow(time - (last || time))) size();
    last = time;
    const t = clamp((time - begun) / RISE);
    if (t === 1) return end();
    paint.dark();
    paint.draw(lit, lie(img, canvas.width, canvas.height), soft(t));
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}

document.addEventListener('astro:page-load', init);
