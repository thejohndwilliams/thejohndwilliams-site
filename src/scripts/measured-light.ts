// /measured-light/. The instrument: a photograph drawn to a 2D canvas, its
// lightness map computed once per photograph with the same L* math the
// build uses, and one zone lifted out on request (every other pixel falls to
// a trace of itself; the zone's edge eases over 1.5 L* so it follows the
// photograph's gradient). The band: a range input across the archive strip names
// the photograph under the mark. Draws only on input, no animation loop.
// Without this script the photograph, the scale and the band still show.
// Listeners bind through an AbortController aborted on re-init.
import { ROMAN, ZONE_NAME, lightnessMap, zoneWeights, pct } from '../utils/zones';

type Study = { file: string; alt: string; w: number; h: number; shares: number[]; colours: (string | null)[]; meanL: number; keyZone: number };
type BandRow = { file: string; alt: string; meanL: number; keyZone: number };

let abort: AbortController | null = null;

/** Fraction of the original kept for pixels outside the chosen zone. */
const TRACE = 0.07;

function initInstrument(signal: AbortSignal): void {
  const root = document.querySelector<HTMLElement>('[data-ml-instrument]');
  const json = document.querySelector<HTMLScriptElement>('[data-ml-studyjson]');
  if (!root || !json) return;
  const studies = JSON.parse(json.textContent || '[]') as Study[];
  const frame = root.querySelector<HTMLElement>('[data-ml-frame]')!;
  const still = root.querySelector<HTMLElement>('[data-ml-still]')!;
  const canvas = root.querySelector<HTMLCanvasElement>('[data-ml-canvas]')!;
  const picks = root.querySelector<HTMLElement>('[data-ml-picks]')!;
  const read = root.querySelector<HTMLElement>('[data-ml-read]')!;
  const steps = Array.from(root.querySelectorAll<HTMLButtonElement>('.ml-step'));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  let current = studies[0];
  let source: ImageData | null = null;
  let zones: Uint8Array | null = null;
  let chosen = -1;
  let token = 0;

  const paint = (): void => {
    if (!source || !zones) return;
    const out = ctx.createImageData(source.width, source.height);
    const s = source.data;
    const o = out.data;
    const w = chosen < 0 ? null : zoneWeights(chosen);
    for (let p = 0, i = 0; p < zones.length; p += 1, i += 4) {
      const keep = w ? TRACE + (1 - TRACE) * w[zones[p]] : 1;
      o[i] = s[i] * keep;
      o[i + 1] = s[i + 1] * keep;
      o[i + 2] = s[i + 2] * keep;
      o[i + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    const label = chosen < 0
      ? `${current.alt}, all zones`
      : `${current.alt}, Zone ${ROMAN[chosen]} only, ${pct(current.shares[chosen])} of the frame`;
    canvas.setAttribute('aria-label', label);
    read.textContent = chosen < 0
      ? `All eleven zones. This frame's median pixel sits in Zone ${ROMAN[current.keyZone]}; its average lightness is ${current.meanL} on a scale of 100.`
      : `Zone ${ROMAN[chosen]}, ${ZONE_NAME[chosen].toLowerCase()}: ${pct(current.shares[chosen], 1)} of this frame.`;
  };

  const syncScale = (): void => {
    steps.forEach((b, z) => {
      const share = current.shares[z];
      const sw = b.querySelector<HTMLElement>('.ml-step__sw')!;
      sw.style.background = current.colours[z] ?? '';
      b.querySelector<HTMLElement>('[data-p]')!.textContent = pct(share);
      b.disabled = share === 0;
      b.setAttribute('aria-pressed', String(z === chosen));
    });
  };

  const load = async (study: Study): Promise<void> => {
    const mine = ++token;
    const img = new Image();
    img.decoding = 'async';
    img.src = `/images/photography/gallery/${study.file}.webp`;
    try {
      await img.decode();
    } catch {
      return;
    }
    if (mine !== token || signal.aborted) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    source = ctx.getImageData(0, 0, canvas.width, canvas.height);
    zones = lightnessMap(source.data);
    current = study;
    if (chosen >= 0 && current.shares[chosen] === 0) chosen = -1;
    frame.style.setProperty('--w', String(study.w));
    frame.style.setProperty('--h', String(study.h));
    still.hidden = true;
    canvas.hidden = false;
    syncScale();
    paint();
  };

  steps.forEach((b, z) => {
    b.addEventListener('click', () => {
      chosen = chosen === z ? -1 : z;
      steps.forEach((x, k) => x.setAttribute('aria-pressed', String(k === chosen)));
      paint();
    }, { signal });
  });

  picks.hidden = false;
  picks.querySelectorAll<HTMLButtonElement>('.ml-pick').forEach((btn) => {
    btn.addEventListener('click', () => {
      const study = studies.find((s) => s.file === btn.dataset.file);
      if (!study || study === current) return;
      picks.querySelectorAll('.ml-pick').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
      void load(study);
    }, { signal });
  });

  // Draw the first photograph once it is near the viewport.
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect();
      void load(current);
    }
  }, { rootMargin: '400px 0px' });
  io.observe(frame);
  signal.addEventListener('abort', () => io.disconnect());
}

function initBand(signal: AbortSignal): void {
  const root = document.querySelector<HTMLElement>('[data-ml-band]');
  const json = document.querySelector<HTMLScriptElement>('[data-ml-bandjson]');
  if (!root || !json) return;
  const rows = JSON.parse(json.textContent || '[]') as BandRow[];
  const range = root.querySelector<HTMLInputElement>('[data-ml-range]')!;
  const mark = root.querySelector<HTMLElement>('[data-ml-mark]')!;
  const link = root.querySelector<HTMLAnchorElement>('[data-ml-link]')!;
  const thumb = root.querySelector<HTMLImageElement>('[data-ml-thumb]')!;
  const title = root.querySelector<HTMLElement>('[data-ml-title]')!;
  const meta = root.querySelector<HTMLElement>('[data-ml-meta]')!;
  range.hidden = false;

  const show = (i: number): void => {
    const r = rows[i];
    if (!r) return;
    mark.style.setProperty('--i', String(i));
    link.href = `/photography/${r.file}/`;
    thumb.src = `/images/photography/thumb/${r.file}.webp`;
    title.textContent = r.alt;
    meta.textContent = `Number ${i + 1} of ${rows.length}. Average lightness ${r.meanL}. Median pixel in Zone ${ROMAN[r.keyZone]}.`;
    range.setAttribute('aria-valuetext', `${r.alt}, number ${i + 1} of ${rows.length}, average lightness ${r.meanL}`);
  };
  range.addEventListener('input', () => show(Number(range.value)), { signal });
  show(Number(range.value));
}

function init(): void {
  abort?.abort();
  if (!document.querySelector('[data-ml-page]')) return;
  abort = new AbortController();
  initInstrument(abort.signal);
  initBand(abort.signal);
}

document.addEventListener('astro:page-load', init);
