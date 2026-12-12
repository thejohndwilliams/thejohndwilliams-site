// The two live figures on /work/figure-proof/. The state console runs the
// same deriveState() the page's worked-cases table uses; the picture check
// draws the record onto a 2D canvas, reads the pixels back and compares each
// bar with its figure. Without this script both stay hidden and the tables
// carry the rules. Listeners bind through an AbortController aborted on
// re-init (interaction hygiene law, 2026-06-09).
import {
  deriveState, STATE_LABEL, BARS, expectedTops, topsFromPixels, compareTops,
  type Envelope, type DeriveOptions,
} from '../utils/figure-proof';

let abort: AbortController | null = null;

const H = 3600_000;

function envelopeFrom(sel: Record<string, string>): { env: Envelope; o: DeriveOptions } {
  const now = 30 * H;
  const env: Envelope = {
    status: sel.status === 'error' ? 'error' : 'ok',
    returnedCount: sel.rows === 'cut' ? 500 : 900,
    totalCount: sel.rows === 'hidden' ? null : 900,
    dataAsOf: sel.fresh === 'old' ? 20 * H : sel.fresh === 'hidden' ? null : now - 60_000,
    minTs: 1,
    maxTs: 24 * H - 1,
    appliedFilters: sel.filters === 'diff' ? { region: 'west' } : sel.filters === 'hidden' ? null : { region: 'all' },
  };
  const o: DeriveOptions = {
    windowStart: 0,
    windowEnd: 24 * H,
    now: sel.period === 'open' ? 24 * H + 600_000 : now,
    filtersRequested: { region: 'all' },
    settleS: sel.period === 'unmeasured' ? null : 3600,
  };
  return { env, o };
}

function initConsole(signal: AbortSignal): void {
  const root = document.querySelector<HTMLElement>('[data-fp-console]');
  const live = root?.querySelector<HTMLElement>('[data-fp-live]');
  const out = root?.querySelector<HTMLElement>('[data-fp-state]');
  const list = root?.querySelector<HTMLElement>('[data-fp-reasons]');
  if (!root || !live || !out || !list) return;
  live.hidden = false;

  const groups = Array.from(root.querySelectorAll<HTMLElement>('[data-fp-group]'));
  const sel: Record<string, string> = {};
  for (const g of groups) sel[g.dataset.fpGroup!] = g.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.dataset.v ?? '';

  const render = (): void => {
    const { env, o } = envelopeFrom(sel);
    const r = deriveState(env, o);
    out.textContent = STATE_LABEL[r.state];
    root.dataset.state = r.state;
    list.replaceChildren();
    const lines = r.reasons.length ? r.reasons : ['Every row came back, the source is fresh, discloses what it applied, and the period has settled'];
    for (const line of lines) {
      const li = document.createElement('li');
      li.textContent = line + '.';
      list.append(li);
    }
  };

  for (const g of groups) {
    g.querySelectorAll<HTMLButtonElement>('.fp-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        sel[g.dataset.fpGroup!] = btn.dataset.v!;
        g.querySelectorAll<HTMLButtonElement>('.fp-opt').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        render();
      }, { signal });
    });
  }
  render();
}

// Canvas geometry, in canvas pixels (the readback works in the same space,
// whatever size CSS draws the canvas at).
const W = 600;
const HGT = 240;
const BASE = 210;
const PLOT = 180;
const SLOT = W / BARS.length;
const BAR_W = 44;

function initPicture(signal: AbortSignal): void {
  const root = document.querySelector<HTMLElement>('[data-fp-picture]');
  const live = root ? Array.from(root.querySelectorAll<HTMLElement>('[data-fp-pic-live]')) : [];
  const canvas = root?.querySelector<HTMLCanvasElement>('[data-fp-canvas]');
  const btn = root?.querySelector<HTMLButtonElement>('[data-fp-break]');
  const out = root?.querySelector<HTMLElement>('[data-fp-check]');
  if (!root || !live.length || !canvas || !btn || !out) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  for (const el of live) el.hidden = false;

  const values = BARS.map((b) => b.value);
  const max = Math.max(...values);
  const xs = BARS.map((_, i) => Math.round(i * SLOT + SLOT / 2));
  const expected = expectedTops(values, max, PLOT, BASE);
  let broken = false;

  const draw = (): void => {
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, W, HGT);
    // Gridlines sit well under the readback threshold, so they never read as a bar.
    ctx.fillStyle = '#242424';
    for (let k = 0; k <= 4; k += 1) ctx.fillRect(0, Math.round(BASE - (PLOT * k) / 4), W, 1);
    ctx.fillStyle = '#f4eade';
    values.forEach((v, i) => {
      const shown = broken && i === 3 ? v * 0.82 : v;
      const top = Math.round(BASE - (shown / max) * PLOT);
      ctx.fillRect(xs[i] - BAR_W / 2, top, BAR_W, BASE - top);
    });
    const px = ctx.getImageData(0, 0, W, HGT).data;
    const found = topsFromPixels(px, W, HGT, xs);
    const bad = compareTops(expected, found);
    root.dataset.check = bad.length ? 'fail' : 'pass';
    out.textContent = bad.length
      ? bad.map((i) => `${BARS[i].label} does not match its figure: drawn at row ${found[i]}, the record puts it at row ${expected[i]}.`).join(' ')
      : `All ${BARS.length} bars match the record, each within one pixel.`;
  };

  btn.addEventListener('click', () => {
    broken = !broken;
    btn.setAttribute('aria-pressed', String(broken));
    btn.textContent = broken ? 'Draw it right' : 'Draw week 4 wrong';
    draw();
  }, { signal });
  draw();
}

function init(): void {
  abort?.abort();
  if (!document.querySelector('[data-fp-page]')) return;
  abort = new AbortController();
  initConsole(abort.signal);
  initPicture(abort.signal);
}

document.addEventListener('astro:page-load', init);
