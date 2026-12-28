// /measured-light/. The instrument: a photograph drawn to a 2D canvas, its
// lightness map computed once per photograph with the same L* math the
// build uses, and one zone lifted out on request (every other pixel falls to
// a trace of itself; the zone's edge eases over 1.5 L* so it follows the
// photograph's gradient). The photograph is also a spot meter: pointing reads
// the value under the reticle, pressing lifts that zone. Any photograph in
// the archive can be measured, from the band or from ?p=<file> (print pages
// link here). The band: a range input across the archive strip names the
// photograph under the mark. Draws only on input, no animation loop.
// Without this script the photograph, the scale and the band still show.
// Listeners bind through an AbortController aborted on re-init.
import { ROMAN, ZONE_NAME, lightnessMap, zoneWeights, zoneOf, pct, lean } from '../utils/zones';

type Split = { shadow: string; light: string; shadowB: number; lightB: number; shift: number; shadowShare: number; lightShare: number };
type Photo = { file: string; alt: string; w: number; h: number; shares: number[]; colours: (string | null)[]; meanL: number; keyZone: number; split: Split | null };
type Instrument = { load: (p: Photo, scroll?: boolean) => void };

let abort: AbortController | null = null;

/** Fraction of the original kept for pixels outside the chosen zone. */
const TRACE = 0.07;

function initInstrument(signal: AbortSignal, archive: Photo[]): Instrument | null {
  const root = document.querySelector<HTMLElement>('[data-ml-instrument]');
  if (!root) return null;
  const frame = root.querySelector<HTMLElement>('[data-ml-frame]')!;
  const still = root.querySelector<HTMLElement>('[data-ml-still]')!;
  const canvas = root.querySelector<HTMLCanvasElement>('[data-ml-canvas]')!;
  const reticle = root.querySelector<HTMLElement>('[data-ml-reticle]')!;
  const picks = root.querySelector<HTMLElement>('[data-ml-picks]')!;
  const read = root.querySelector<HTMLElement>('[data-ml-read]')!;
  const steps = Array.from(root.querySelectorAll<HTMLButtonElement>('.ml-step'));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const byFile = new Map(archive.map((p) => [p.file, p]));
  const firstFile = picks.querySelector<HTMLButtonElement>('.ml-pick')?.dataset.file ?? archive[0].file;
  let current = byFile.get(firstFile) ?? archive[0];
  /** The photograph last asked for. It leads `current` until its file has drawn. */
  let wanted = current;
  let source: ImageData | null = null;
  let lmap: Uint8Array | null = null;
  /** Zones lifted out of the frame; empty means all zones. */
  let chosen: number[] = [];
  let token = 0;
  let loaded = false;
  const ranges = Array.from(root.querySelectorAll<HTMLButtonElement>('.ml-range-btn'));
  const rangesBox = root.querySelector<HTMLElement>('[data-ml-ranges]');
  const signedB = (x: number) => `${x > 0 ? '+' : x < 0 ? '\u2212' : ''}${Math.abs(x).toFixed(1)}`;

  const shareOf = (zs: number[]): number => zs.reduce((a, z) => a + current.shares[z], 0);
  const stateLine = (): string => {
    if (!chosen.length) return `All eleven zones. This frame's median pixel sits in Zone ${ROMAN[current.keyZone]}; its average lightness is ${current.meanL} on a scale of 100.`;
    if (chosen.length === 1) return `Zone ${ROMAN[chosen[0]]}, ${ZONE_NAME[chosen[0]].toLowerCase()}: ${pct(current.shares[chosen[0]], 1)} of this frame.`;
    const shadows = chosen[0] === 1;
    const sp = current.split;
    const name = shadows ? 'The shadows, Zones I to III' : 'The light, Zones VII to X';
    const colour = sp ? ` ${shadows ? 'Their' : 'Its'} average color ${lean(shadows ? sp.shadowB : sp.lightB)} (${signedB(shadows ? sp.shadowB : sp.lightB)} on the blue to yellow scale).` : '';
    return `${name}: ${pct(shareOf(chosen), 1)} of this frame.${colour}`;
  };

  const paint = (): void => {
    if (!source || !lmap) return;
    const out = ctx.createImageData(source.width, source.height);
    const s = source.data;
    const o = out.data;
    let w: Float32Array | null = null;
    if (chosen.length) {
      w = new Float32Array(201);
      for (const z of chosen) {
        const zw = zoneWeights(z);
        for (let k = 0; k <= 200; k += 1) w[k] = Math.max(w[k], zw[k]);
      }
    }
    for (let p = 0, i = 0; p < lmap.length; p += 1, i += 4) {
      const keep = w ? TRACE + (1 - TRACE) * w[lmap[p]] : 1;
      o[i] = s[i] * keep;
      o[i + 1] = s[i + 1] * keep;
      o[i + 2] = s[i + 2] * keep;
      o[i + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    canvas.setAttribute('aria-label', !chosen.length
      ? `${current.alt}, all zones`
      : `${current.alt}, ${chosen.map((z) => `Zone ${ROMAN[z]}`).join(', ')} only, ${pct(shareOf(chosen))} of the frame`);
    read.textContent = stateLine();
  };

  const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
  const choose = (zs: number[]): void => {
    chosen = zs;
    steps.forEach((x, k) => x.setAttribute('aria-pressed', String(chosen.length === 1 && chosen[0] === k)));
    ranges.forEach((x) => x.setAttribute('aria-pressed', String(same(chosen, x.dataset.zones!.split(',').map(Number)))));
    paint();
  };

  const syncScale = (): void => {
    steps.forEach((b, z) => {
      const share = current.shares[z];
      b.querySelector<HTMLElement>('.ml-step__sw')!.style.background = current.colours[z] ?? '';
      b.querySelector<HTMLElement>('[data-p]')!.textContent = pct(share);
      b.disabled = share === 0;
      b.setAttribute('aria-pressed', String(chosen.length === 1 && chosen[0] === z));
    });
    ranges.forEach((x) => { x.disabled = shareOf(x.dataset.zones!.split(',').map(Number)) === 0; });
    picks.querySelectorAll<HTMLButtonElement>('.ml-pick').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.file === current.file)));
  };

  const load = async (photo: Photo, scroll = false): Promise<void> => {
    const mine = ++token;
    wanted = photo;
    if (scroll) root.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    const img = new Image();
    img.decoding = 'async';
    img.src = `/images/photography/gallery/${photo.file}.webp`;
    try {
      await img.decode();
    } catch {
      if (mine === token) wanted = current;
      return;
    }
    if (mine !== token || signal.aborted) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    source = ctx.getImageData(0, 0, canvas.width, canvas.height);
    lmap = lightnessMap(source.data);
    current = photo;
    loaded = true;
    if (chosen.length && shareOf(chosen) === 0) chosen = [];
    frame.style.setProperty('--w', String(photo.w));
    frame.style.setProperty('--h', String(photo.h));
    still.hidden = true;
    canvas.hidden = false;
    reticle.hidden = true;
    syncScale();
    paint();
  };

  steps.forEach((b, z) => {
    b.addEventListener('click', () => choose(chosen.length === 1 && chosen[0] === z ? [] : [z]), { signal });
  });
  if (rangesBox) rangesBox.hidden = false;
  ranges.forEach((b) => {
    const zs = b.dataset.zones!.split(',').map(Number);
    b.addEventListener('click', () => choose(same(chosen, zs) ? [] : zs), { signal });
  });

  picks.hidden = false;
  const pickButtons = Array.from(picks.querySelectorAll<HTMLButtonElement>('.ml-pick'));
  pickButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = byFile.get(btn.dataset.file!);
      if (p && p !== wanted) void load(p);
    }, { signal });
  });
  document.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape') {
      choose([]);
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const index = pickButtons.findIndex((btn) => btn.dataset.file === wanted.file);
    if (index < 0) return;
    const nextIndex = event.key === 'ArrowRight'
      ? Math.min(pickButtons.length - 1, index + 1)
      : Math.max(0, index - 1);
    const next = byFile.get(pickButtons[nextIndex]?.dataset.file || '');
    if (!next || next === wanted) return;
    event.preventDefault();
    void load(next);
  }, { signal });

  // The spot meter. Pointer position to canvas pixel; the reading is the
  // half-unit L* the lightness map already holds for that pixel.
  const sample = (e: PointerEvent): { L: number; zone: number } | null => {
    if (!lmap || !source) return null;
    const r = canvas.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    const fy = (e.clientY - r.top) / r.height;
    const x = Math.floor(fx * source.width);
    const y = Math.floor(fy * source.height);
    if (x < 0 || y < 0 || x >= source.width || y >= source.height) return null;
    const L = lmap[y * source.width + x] / 2;
    reticle.hidden = false;
    reticle.style.left = `${fx * 100}%`;
    reticle.style.top = `${fy * 100}%`;
    return { L, zone: zoneOf(L) };
  };
  const spotLine = (s: { L: number; zone: number }): string =>
    `Spot reading: lightness ${s.L.toFixed(1)}, Zone ${ROMAN[s.zone]}, ${ZONE_NAME[s.zone].toLowerCase()}.`;

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const s = sample(e);
    if (s) read.textContent = spotLine(s);
  }, { signal });
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    reticle.hidden = true;
    read.textContent = stateLine();
  }, { signal });
  canvas.addEventListener('pointerdown', (e) => {
    const s = sample(e);
    if (!s) return;
    choose([s.zone]);
    read.textContent = `${spotLine(s)} ${pct(current.shares[s.zone], 1)} of this frame sits in that zone.`;
  }, { signal });

  // Draw the requested photograph once the instrument is near the viewport.
  const want = new URLSearchParams(location.search).get('p');
  if (want && byFile.has(want)) wanted = current = byFile.get(want)!;
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect();
      // A photograph already chosen keeps its place; only an untouched page asks for the first.
      if (!loaded && token === 0) void load(current);
    }
  }, { rootMargin: '400px 0px' });
  io.observe(frame);
  signal.addEventListener('abort', () => io.disconnect());

  return { load: (p, scroll) => { void load(p, scroll); } };
}

function initBand(root: HTMLElement, signal: AbortSignal, archive: Photo[], instrument: Instrument | null): void {
  const byFile = new Map(archive.map((p) => [p.file, p]));
  const order: Photo[] = root.dataset.order
    ? (JSON.parse(root.dataset.order) as string[]).map((f) => byFile.get(f)!).filter(Boolean)
    : archive;
  const kind = root.dataset.kind ?? 'light';
  const range = root.querySelector<HTMLInputElement>('[data-ml-range]')!;
  const mark = root.querySelector<HTMLElement>('[data-ml-mark]')!;
  const link = root.querySelector<HTMLAnchorElement>('[data-ml-link]')!;
  const thumb = root.querySelector<HTMLImageElement>('[data-ml-thumb]')!;
  const title = root.querySelector<HTMLElement>('[data-ml-title]')!;
  const meta = root.querySelector<HTMLElement>('[data-ml-meta]')!;
  const measure = root.querySelector<HTMLButtonElement>('[data-ml-measure]')!;
  const signedB = (x: number) => `${x > 0 ? '+' : x < 0 ? '\u2212' : ''}${Math.abs(x).toFixed(1)}`;
  range.hidden = false;
  if (instrument) measure.hidden = false;

  const describe = (r: Photo, i: number): string => {
    if (kind === 'split' && r.split) {
      return `Light ${signedB(r.split.lightB)}, shadows ${signedB(r.split.shadowB)} on the blue to yellow scale. Shift ${signedB(r.split.shift)}.`;
    }
    return `Number ${i + 1} of ${order.length}. Average lightness ${r.meanL}. Median pixel in Zone ${ROMAN[r.keyZone]}.`;
  };
  const show = (i: number): void => {
    const r = order[i];
    if (!r) return;
    mark.style.setProperty('--i', String(i));
    link.href = `/photography/${r.file}/`;
    thumb.src = `/images/photography/thumb/${r.file}.webp`;
    title.textContent = r.alt;
    meta.textContent = describe(r, i);
    range.setAttribute('aria-valuetext', `${r.alt}, number ${i + 1} of ${order.length}. ${describe(r, i)}`);
  };
  range.addEventListener('input', () => show(Number(range.value)), { signal });
  measure.addEventListener('click', () => {
    const r = order[Number(range.value)];
    if (r && instrument) instrument.load(r, true);
  }, { signal });
  show(Number(range.value));
}

function init(): void {
  abort?.abort();
  if (!document.querySelector('[data-ml-page]')) return;
  const json = document.querySelector<HTMLScriptElement>('[data-ml-archive]');
  if (!json) return;
  const archive = JSON.parse(json.textContent || '[]') as Photo[];
  abort = new AbortController();
  const instrument = initInstrument(abort.signal, archive);
  document.querySelectorAll<HTMLElement>('[data-ml-band]').forEach((band) => initBand(band, abort!.signal, archive, instrument));
}

document.addEventListener('astro:page-load', init);
