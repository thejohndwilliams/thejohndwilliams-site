import { describe, it, expect } from 'vitest';
import {
  deriveState, worst, displayCount, COUNT_EXAMPLE, READERS, READ_N, interval,
  topsFromPixels, compareTops, expectedTops, BARS, STATE_LABEL, ORDER,
  type Envelope, type DeriveOptions,
} from '../src/utils/figure-proof';

// Mirrors states.py in John's research build (2026-12-12): a figure's state
// comes from its source envelope by code, never from the model.
const H = 3600_000;
const opts: DeriveOptions = { windowStart: 0, windowEnd: 24 * H, now: 30 * H, filtersRequested: { region: 'all' }, settleS: 3600 };
const good: Envelope = { status: 'ok', returnedCount: 900, totalCount: 900, dataAsOf: 29.99 * H, minTs: 1, maxTs: 24 * H - 1, appliedFilters: { region: 'all' } };

describe('envelope to state', () => {
  it('a complete, fresh, disclosed, settled answer is verified', () => {
    expect(deriveState(good, opts)).toEqual({ state: 'verified', reasons: [] });
  });
  it('an error is failed, whatever else the envelope says', () => {
    expect(deriveState({ ...good, status: 'error' }, opts).state).toBe('failed');
    expect(deriveState({ ...good, returnedCount: null }, opts).state).toBe('failed');
  });
  it('a cut-off page is incomplete; so is a page that fills the limit with no total', () => {
    expect(deriveState({ ...good, returnedCount: 500 }, opts).state).toBe('partial');
    const r = deriveState({ ...good, totalCount: null, returnedCount: 1000 }, { ...opts, pageLimit: 1000 });
    expect(r.state).toBe('partial');
    expect(r.reasons.some((x) => x.includes('page limit'))).toBe(true);
  });
  it('different filters from the ones requested is incomplete', () => {
    expect(deriveState({ ...good, appliedFilters: { region: 'west' } }, opts).state).toBe('partial');
  });
  it('a source that stopped updating is out of date', () => {
    expect(deriveState({ ...good, dataAsOf: 20 * H }, opts).state).toBe('stale');
  });
  it('a source that hides its total, freshness or filters cannot be checked', () => {
    const r = deriveState({ ...good, totalCount: null }, opts);
    expect(r.state).toBe('unconfirmed');
    expect(r.reasons[0]).toContain('a total');
  });
  it('an open window, or one whose lateness is unmeasured, is still arriving', () => {
    expect(deriveState(good, { ...opts, now: 24.5 * H }).state).toBe('provisional');
    expect(deriveState(good, { ...opts, settleS: null }).state).toBe('provisional');
  });
  it('the worst state wins and every reason is kept', () => {
    const r = deriveState({ ...good, returnedCount: 500, dataAsOf: 20 * H, totalCount: 900 }, { ...opts, now: 24.5 * H });
    expect(r.state).toBe('partial');
    expect(r.reasons.length).toBe(3); // incomplete, out of date, still arriving
    expect(worst(['verified', 'stale', 'provisional'])).toBe('stale');
    expect(worst([])).toBe('missing');
  });
  it('every state has plain words', () => {
    for (const s of ORDER) expect(STATE_LABEL[s].length).toBeGreaterThan(0);
  });
});

describe('a change is never computed from an incomplete count', () => {
  it('the worked example: the page says at least 5,000 and refuses the change', () => {
    const { prior, returned, total } = COUNT_EXAMPLE;
    const cut = displayCount(prior, returned, total);
    expect(cut).toEqual({ value: 'at least 5,000', change: 'not computed', reason: '5,000 of 10,251 rows came back' });
    expect(displayCount(prior, total, total)).toMatchObject({ value: '10,251', change: '+64.4%' });
    // The figure the naive dashboard would have shown.
    expect(((returned - prior) / prior) * 100).toBeCloseTo(-19.8, 1);
  });
  it('no total disclosed is incomplete too', () => {
    expect(displayCount(100, 80, null).change).toBe('not computed');
  });
});

describe('the reading test as published', () => {
  it('first-run counts out of 96 and their Wilson intervals', () => {
    expect(READ_N).toBe(96);
    expect(READERS.map((r) => [r.small, r.hosted])).toEqual([[58, 61], [56, 96], [69, 96]]);
    expect(interval(96)).toEqual({ pct: '100.0', lo: '96.2', hi: '100.0' });
    expect(interval(69).pct).toBe('71.9');
  });
});

describe('the picture check', () => {
  const W = 60, Hh = 50;
  const paint = (tops: number[], xs: number[]) => {
    const px = new Uint8ClampedArray(W * Hh * 4);
    xs.forEach((x, i) => {
      for (let y = tops[i]; y < 45; y += 1) {
        const k = (y * W + x) * 4;
        px[k] = px[k + 1] = px[k + 2] = 240; px[k + 3] = 255;
      }
    });
    return px;
  };
  const xs = [10, 30, 50];
  it('reads each bar top back out of the pixels', () => {
    expect(topsFromPixels(paint([20, 5, 30], xs), W, Hh, xs)).toEqual([20, 5, 30]);
  });
  it('names the one bar drawn wrong, and passes the rest within a pixel', () => {
    const expected = [20, 5, 30];
    expect(compareTops(expected, topsFromPixels(paint([21, 5, 30], xs), W, Hh, xs))).toEqual([]);
    expect(compareTops(expected, topsFromPixels(paint([20, 12, 30], xs), W, Hh, xs))).toEqual([1]);
  });
  it('a bar that never drew is a failure, not a pass', () => {
    expect(compareTops([20], [-1])).toEqual([0]);
  });
  it('expected tops follow the record', () => {
    const max = Math.max(...BARS.map((b) => b.value));
    const t = expectedTops(BARS.map((b) => b.value), max, 200, 220);
    expect(t[5]).toBe(20);
    expect(t.every((y) => y >= 20 && y <= 220)).toBe(true);
  });
});
