/**
 * The rules published on /work/figure-proof/. A faithful port of three pieces
 * of John's personal research build (Python and PostgreSQL, synthetic data,
 * not public): the envelope-to-state rule (states.py), the incomplete-count
 * rule for changes, and the pixel readback that checks a drawn chart against
 * its own record. The page's figures and static tables run these functions,
 * so what the reader sees is the rule itself, not a description of it.
 * Unit-tested in tests/figure-proof.test.ts (2026-12-12).
 */

import { wilson } from './wilson';

/** Ordered best to worst. A figure takes the worst state of its sources. */
export const ORDER = ['verified', 'provisional', 'unconfirmed', 'stale', 'partial', 'missing', 'failed'] as const;
export type State = (typeof ORDER)[number];

/** Plain words for each state, as the dashboard prints them. */
export const STATE_LABEL: Record<State, string> = {
  verified: 'Verified',
  provisional: 'Still arriving',
  unconfirmed: 'Cannot be checked',
  stale: 'Out of date',
  partial: 'Incomplete',
  missing: 'No data',
  failed: 'Failed',
};

/** What a source call says about its own answer. Any field may be absent. */
export interface Envelope {
  status: 'ok' | 'error';
  returnedCount: number | null;
  totalCount?: number | null;
  /** Epoch milliseconds. */
  dataAsOf?: number | null;
  minTs?: number | null;
  maxTs?: number | null;
  appliedFilters?: Record<string, string> | null;
}

export interface DeriveOptions {
  windowStart: number;
  windowEnd: number;
  now: number;
  filtersRequested?: Record<string, string> | null;
  /** Seconds after the window closes before late rows stop arriving. null = never measured. */
  settleS?: number | null;
  freshnessSlaS?: number;
  pageLimit?: number | null;
  expectedMinRows?: number;
}

export function worst(states: State[]): State {
  if (!states.length) return 'missing';
  return states.reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a));
}

const sameFilters = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
};

/** Envelope to state. Pure: no model, no network. Returns the state and every reason found. */
export function deriveState(env: Envelope, o: DeriveOptions): { state: State; reasons: string[] } {
  const reasons: string[] = [];
  const found = new Set<State>();
  const flag = (s: State, why: string): void => {
    found.add(s);
    reasons.push(why);
  };
  const sla = (o.freshnessSlaS ?? 300) * 1000;
  const settle = o.settleS === undefined ? 0 : o.settleS;

  if (env.status !== 'ok') return { state: 'failed', reasons: ['The source reported an error'] };
  const rc = env.returnedCount;
  const tc = env.totalCount ?? null;
  if (rc === null || rc === undefined) return { state: 'failed', reasons: ['The envelope does not say how many rows came back'] };

  if (rc === 0 && (o.expectedMinRows ?? 0) > 0) flag('missing', `No rows, where at least ${o.expectedMinRows} are normal`);
  if (tc !== null && rc < tc) flag('partial', `${rc.toLocaleString('en-US')} of ${tc.toLocaleString('en-US')} rows came back`);
  if (tc === null && o.pageLimit != null && rc >= o.pageLimit) flag('partial', `The row count equals the page limit and no total was disclosed`);
  for (const t of [env.minTs, env.maxTs]) {
    if (t != null && !(o.windowStart <= t && t < o.windowEnd)) {
      flag('partial', 'Rows fall outside the requested period');
      break;
    }
  }
  if (env.dataAsOf != null) {
    const need = Math.min(o.windowEnd, o.now - sla);
    if (env.dataAsOf < need) flag('stale', 'The source has not updated since before the period it was asked about');
  }
  if (o.filtersRequested && env.appliedFilters && !sameFilters(env.appliedFilters, o.filtersRequested)) {
    flag('partial', 'The source applied different filters from the ones requested');
  }
  const lacking: string[] = [];
  if (tc === null) lacking.push('a total');
  if (env.dataAsOf == null) lacking.push('how fresh it is');
  if (env.appliedFilters == null) lacking.push('the filters it applied');
  if (lacking.length) flag('unconfirmed', `The source does not disclose ${lacking.join(', ')}`);
  if (settle === null) flag('provisional', 'How late rows arrive on this stream has not been measured yet');
  else if (o.now < o.windowEnd + settle * 1000) flag('provisional', 'The period is still open, or its rows are normally still arriving');

  return found.size ? { state: worst([...found]), reasons } : { state: 'verified', reasons: [] };
}

/** A change is never computed from an incomplete count. */
export function displayCount(prior: number, returned: number, total: number | null): { value: string; change: string; reason: string | null } {
  const complete = total !== null && returned >= total;
  if (!complete) {
    return {
      value: `at least ${returned.toLocaleString('en-US')}`,
      change: 'not computed',
      reason: total === null ? 'The source did not disclose a total' : `${returned.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} rows came back`,
    };
  }
  return { value: total.toLocaleString('en-US'), change: signedPct((total - prior) / prior), reason: null };
}

export const signedPct = (x: number): string => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`;

/** The worked example: a page of 5,000 rows where the source holds 10,251. */
export const COUNT_EXAMPLE = { prior: 6235, returned: 5000, total: 10251 } as const;

// ---------------------------------------------------------------- the reading test

export interface ReaderRow {
  reader: string;
  how: string;
  small: number;
  hosted: number;
}

/** Requests entirely right out of 96, first run of each (synthetic request set). */
export const READ_N = 96;
export const READERS: ReaderRow[] = [
  { reader: 'One form', how: 'One call, no quotes', small: 58, hosted: 61 },
  { reader: 'Form with quotes', how: 'One call, every claim quotes the request', small: 56, hosted: 96 },
  { reader: 'Narrow questions', how: 'Twenty-one questions, each with a quote', small: 69, hosted: 96 },
];

export function interval(k: number, n = READ_N): { pct: string; lo: string; hi: string } {
  const [lo, hi] = wilson(k, n);
  const f = (x: number) => (x * 100).toFixed(1);
  return { pct: f(k / n), lo: f(lo), hi: f(hi) };
}

// ---------------------------------------------------------------- the picture check

/**
 * Read the top edge of each bar back out of an RGBA pixel buffer: for each
 * column x, the first row from the top whose brightness passes `threshold`.
 * Returns -1 for a column with no lit pixel.
 */
export function topsFromPixels(data: ArrayLike<number>, width: number, height: number, xs: number[], threshold = 96): number[] {
  return xs.map((x) => {
    const col = Math.max(0, Math.min(width - 1, Math.round(x)));
    for (let y = 0; y < height; y += 1) {
      const i = (y * width + col) * 4;
      const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      if (data[i + 3] > 0 && lum >= threshold) return y;
    }
    return -1;
  });
}

/** Indices of bars whose drawn top differs from the expected top by more than `tol` pixels. */
export function compareTops(expected: number[], found: number[], tol = 1): number[] {
  const bad: number[] = [];
  expected.forEach((e, i) => {
    if (found[i] === undefined || found[i] < 0 || Math.abs(found[i] - e) > tol) bad.push(i);
  });
  return bad;
}

/** Synthetic weekly figures for the picture-check demonstration. */
export const BARS = [
  { label: 'Week 1', value: 412 },
  { label: 'Week 2', value: 468 },
  { label: 'Week 3', value: 391 },
  { label: 'Week 4', value: 527 },
  { label: 'Week 5', value: 503 },
  { label: 'Week 6', value: 586 },
];

/** Expected top row of each bar for a plot of `plotH` pixels whose baseline sits at `baseY`. */
export function expectedTops(values: number[], max: number, plotH: number, baseY: number): number[] {
  return values.map((v) => Math.round(baseY - (v / max) * plotH));
}
