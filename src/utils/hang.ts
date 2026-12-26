/**
 * Hangs a category in rows that share one height and end flush on both sides,
 * in the order the photographs are listed. Replaces CSS columns, whose ends
 * stopped as much as 739px apart and left black holes above the next room
 * (2026-12-26). Widths are shares of the row, so one plan holds at any size.
 */
export interface Hung {
  /** Prints in this print's row. */
  n: number;
  /** This print's share of the row's width, gaps taken out first. */
  s: number;
}

/** `span` is the row's width over the height we would like it to have. */
export function hang(ratios: number[], span: number, maxPerRow = 6): Hung[] {
  const N = ratios.length;
  const cost = new Array<number>(N + 1).fill(Infinity);
  const from = new Array<number>(N + 1).fill(0);
  cost[0] = 0;
  for (let end = 1; end <= N; end += 1) {
    let sum = 0;
    for (let start = end - 1; start >= 0 && end - start <= maxPerRow; start -= 1) {
      sum += ratios[start];
      // Height against the wish, in stops: twice as tall and half as tall
      // are equally wrong.
      const c = cost[start] + Math.log2(span / sum) ** 2;
      if (c < cost[end]) { cost[end] = c; from[end] = start; }
    }
  }
  const out = new Array<Hung>(N);
  for (let end = N; end > 0; end = from[end]) {
    const start = from[end];
    const sum = ratios.slice(start, end).reduce((a, b) => a + b, 0);
    for (let i = start; i < end; i += 1) out[i] = { n: end - start, s: ratios[i] / sum };
  }
  return out;
}
