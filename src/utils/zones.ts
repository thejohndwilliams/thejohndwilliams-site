/**
 * The Zone System, measured. Used by /measured-light/, its build script
 * (scripts/build-zone-data.mjs) and its unit tests (tests/zones.test.ts).
 *
 * Ansel Adams and Fred Archer divided the tonal scale into eleven zones,
 * 0 (total black) to X (paper white), with Zone V at middle grey. Adams
 * placed zones by exposure on the negative. This module reads the other end
 * of the process, the finished print: each pixel's perceptual lightness
 * (CIE L*, 0 to 100) is assigned to the zone whose value it is nearest,
 * Zone n at L* = 10n. An 18% grey card has L* of about 49.5, so it lands in
 * Zone V, as the system requires. Pure functions, no DOM (2026-12-16).
 */

export const ZONES = 11;
export const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;

/** Short plain-language names, in this site's own words. */
export const ZONE_NAME = [
  'Total black',
  'Black with a trace of tone',
  'First texture in the shadows',
  'Shadow with full detail',
  'Deep midtone',
  'Middle grey',
  'Light midtone',
  'Highlight with full texture',
  'Last trace of texture',
  'Near white',
  'Paper white',
] as const;

const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** sRGB bytes to relative luminance Y (Rec. 709 primaries, D65). */
export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
}

/** Relative luminance to CIE L*. */
export function lightnessFromY(y: number): number {
  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (24389 / 27) * y;
}

export const lightness = (r: number, g: number, b: number): number => lightnessFromY(luminance(r, g, b));

export function zoneOf(L: number): number {
  return Math.max(0, Math.min(10, Math.round(L / 10)));
}

/** sRGB byte to linear light, memoised. Exact: it is the same curve as lin(). */
const LIN = Array.from({ length: 256 }, (_, i) => lin(i / 255));

/** Zone index for every pixel of an RGBA buffer. */
export function zoneMap(data: ArrayLike<number>): Uint8Array {
  const n = data.length >> 2;
  const out = new Uint8Array(n);
  for (let p = 0, i = 0; p < n; p += 1, i += 4) {
    const y = 0.2126 * LIN[data[i]] + 0.7152 * LIN[data[i + 1]] + 0.0722 * LIN[data[i + 2]];
    out[p] = zoneOf(lightnessFromY(y));
  }
  return out;
}

/** L* of every pixel at half-unit precision (0..200), for display masks. */
export function lightnessMap(data: ArrayLike<number>): Uint8Array {
  const n = data.length >> 2;
  const out = new Uint8Array(n);
  for (let p = 0, i = 0; p < n; p += 1, i += 4) {
    const L = lightnessFromY(0.2126 * LIN[data[i]] + 0.7152 * LIN[data[i + 1]] + 0.0722 * LIN[data[i + 2]]);
    out[p] = Math.max(0, Math.min(200, Math.round(L * 2)));
  }
  return out;
}

/**
 * Display weight for each half-unit L* when one zone is lifted out: 1 inside
 * the zone, easing to 0 over `soft` L* units past its edge so the boundary
 * follows the photograph's own gradient instead of stepping. Counts never
 * use this; they use zoneOf()'s hard boundary.
 */
export function zoneWeights(zone: number, soft = 1.5): Float32Array {
  const lut = new Float32Array(201);
  const lo = zone === 0 ? -Infinity : zone * 10 - 5;
  const hi = zone === 10 ? Infinity : zone * 10 + 5;
  for (let k = 0; k <= 200; k += 1) {
    const L = k / 2;
    const d = L < lo ? lo - L : L > hi ? L - hi : 0;
    const t = Math.max(0, 1 - d / soft);
    lut[k] = t * t * (3 - 2 * t);
  }
  return lut;
}

export interface ZoneSummary {
  /** Share of the frame in each zone, 0 to 1. */
  shares: number[];
  /** Mean L* of the whole frame. */
  meanL: number;
  /** The zone that holds the median pixel. */
  keyZone: number;
  /** Mean sRGB colour of the pixels in each zone, as #rrggbb, or null when empty. */
  colours: (string | null)[];
}

const hex = (v: number): string => Math.round(v).toString(16).padStart(2, '0');

export function summarise(data: ArrayLike<number>): ZoneSummary {
  const n = data.length >> 2;
  const count = new Array<number>(ZONES).fill(0);
  const sum = Array.from({ length: ZONES }, () => [0, 0, 0]);
  let lSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const L = lightnessFromY(0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b]);
    const z = zoneOf(L);
    count[z] += 1;
    sum[z][0] += r; sum[z][1] += g; sum[z][2] += b;
    lSum += L;
  }
  const shares = count.map((c) => (n ? c / n : 0));
  let acc = 0;
  let keyZone = 0;
  for (let z = 0; z < ZONES; z += 1) {
    acc += shares[z];
    if (acc >= 0.5) { keyZone = z; break; }
  }
  const colours = count.map((c, z) => (c ? `#${hex(sum[z][0] / c)}${hex(sum[z][1] / c)}${hex(sum[z][2] / c)}` : null));
  return { shares, meanL: n ? lSum / n : 0, keyZone, colours };
}

/** Pooled shares across many photographs, each weighted equally. */
export function pooledShares(all: number[][]): number[] {
  const out = new Array<number>(ZONES).fill(0);
  for (const s of all) s.forEach((v, z) => { out[z] += v / all.length; });
  return out;
}

export const pct = (x: number, digits = 0): string => `${(x * 100).toFixed(digits)}%`;

// ---------------------------------------------------------------- colour

/** sRGB bytes to CIELAB (D65). */
export function toLab(r: number, g: number, b: number): [number, number, number] {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** The shadows (Zones I to III) and the light (Zones VII to X). Zone 0 is
 * left out of the shadows: total black carries no colour to measure. */
export const SHADOW_ZONES = [1, 2, 3] as const;
export const LIGHT_ZONES = [7, 8, 9, 10] as const;

export interface Split {
  /** Mean colour of the shadow pixels and the light pixels, #rrggbb. */
  shadow: string;
  light: string;
  /** Mean CIELAB b* (blue to yellow) and a* (green to magenta) of each. */
  shadowB: number;
  lightB: number;
  shadowA: number;
  lightA: number;
  /** lightB - shadowB: positive when the light is warmer than the shadows. */
  shift: number;
  /** Share of the frame in each set. */
  shadowShare: number;
  lightShare: number;
}

/** Minimum share of the frame each set needs before its colour is reported. */
export const SPLIT_MIN_SHARE = 0.005;

/**
 * The split between the colour of a photograph's shadows and its light,
 * measured in CIELAB. This site's own measure (2026-12-17): the difference
 * in mean b* between the light and the shadows. Returns null when either
 * set is under SPLIT_MIN_SHARE of the frame.
 */
export function splitOf(data: ArrayLike<number>): Split | null {
  const n = data.length >> 2;
  const acc = { s: [0, 0, 0, 0, 0, 0], l: [0, 0, 0, 0, 0, 0] };
  let ns = 0, nl = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const [L, A, B] = toLab(r, g, b);
    const z = zoneOf(L);
    const t = z >= 1 && z <= 3 ? acc.s : z >= 7 ? acc.l : null;
    if (!t) continue;
    t[0] += r; t[1] += g; t[2] += b; t[3] += A; t[4] += B;
    if (t === acc.s) ns += 1; else nl += 1;
  }
  if (!n || ns / n < SPLIT_MIN_SHARE || nl / n < SPLIT_MIN_SHARE) return null;
  const col = (t: number[], k: number) => `#${hex(t[0] / k)}${hex(t[1] / k)}${hex(t[2] / k)}`;
  const r2 = (v: number) => Math.round(v * 10) / 10;
  const shadowB = acc.s[4] / ns, lightB = acc.l[4] / nl;
  return {
    shadow: col(acc.s, ns),
    light: col(acc.l, nl),
    shadowB: r2(shadowB),
    lightB: r2(lightB),
    shadowA: r2(acc.s[3] / ns),
    lightA: r2(acc.l[3] / nl),
    shift: r2(lightB - shadowB),
    shadowShare: Math.round((ns / n) * 10000) / 10000,
    lightShare: Math.round((nl / n) * 10000) / 10000,
  };
}

/** Plain words for a mean b*: which way a set of pixels leans. */
export function lean(b: number): string {
  if (b <= -2) return 'leans blue';
  if (b >= 2) return 'leans warm';
  return 'is close to neutral';
}
