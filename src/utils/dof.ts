/**
 * Thin-lens depth of field and geometric circle of confusion.
 *
 * Lengths are millimetres unless a helper says otherwise. The formulas are
 * the standard thin-lens ones (hyperfocal with the +f term, Zeiss circle of
 * confusion = sensor diagonal / 1500). Nothing here is copied from another
 * project's source.
 *
 * Changing the sensor keeps the same lens and focus distance. It does not
 * match field of view. The smaller frame crops the picture and tightens the
 * circle of confusion.
 */

export const COC_DIVISOR = 1500;

export type SensorId = 'full-frame' | 'aps-c' | 'super-35' | 'mft' | 'one-inch' | 'phone';

export interface Sensor {
  id: SensorId;
  label: string;
  w: number;
  h: number;
}

export const SENSORS: Record<SensorId, Sensor> = {
  'full-frame': { id: 'full-frame', label: 'Full frame', w: 36, h: 24 },
  'aps-c': { id: 'aps-c', label: 'APS-C', w: 23.6, h: 15.6 },
  'super-35': { id: 'super-35', label: 'Super 35', w: 24.89, h: 18.66 },
  // Four Thirds standard. Micro Four Thirds uses the same frame.
  mft: { id: 'mft', label: 'Micro Four Thirds', w: 17.3, h: 13 },
  // 1-inch type (13.2 x 8.8 mm), the usual compact-camera size.
  'one-inch': { id: 'one-inch', label: '1-inch', w: 13.2, h: 8.8 },
  // A common flagship phone main sensor, about 1/1.28 inch type. Not a
  // claim about any particular handset.
  phone: { id: 'phone', label: 'Phone', w: 9.8, h: 7.3 },
};

export interface DofResult {
  sensor_id: SensorId;
  sensor_label: string;
  sensor_w: number;
  sensor_h: number;
  coc_limit_mm: number;
  focal_mm: number;
  f_number: number;
  focus_mm: number;
  hyperfocal_mm: number;
  near_mm: number;
  far_mm: number;
  total_mm: number;
  fov_h_deg: number;
  fov_v_deg: number;
}

/** Log slider for aperture, f/1.4 through f/22. */
export const APERTURE = { min: 1.4, max: 22 } as const;
/** Log slider for subject distance, in metres. */
export const DISTANCE_M = { min: 0.5, max: 60 } as const;

export function diagonal(widthMm: number, heightMm: number): number {
  return Math.hypot(widthMm, heightMm);
}

export function cocLimit(widthMm: number, heightMm: number, divisor: number = COC_DIVISOR): number {
  if (divisor <= 0) throw new Error('divisor must be positive');
  return diagonal(widthMm, heightMm) / divisor;
}

/** Hyperfocal distance in mm. H = f^2 / (N c) + f. */
export function hyperfocal(focalMm: number, fNumber: number, cocMm: number): number {
  if (focalMm <= 0 || fNumber <= 0 || cocMm <= 0) {
    throw new Error('focal length, f-number and CoC must be positive');
  }
  return (focalMm * focalMm) / (fNumber * cocMm) + focalMm;
}

/** Near limit in mm. Assumes focus is beyond the focal length. */
export function nearLimit(focusMm: number, hyperfocalMm: number, focalMm: number): number {
  const denom = hyperfocalMm + focusMm - 2 * focalMm;
  if (denom <= 0) return 0;
  return (focusMm * (hyperfocalMm - focalMm)) / denom;
}

/** Far limit in mm, or infinity when focused at or beyond H. */
export function farLimit(focusMm: number, hyperfocalMm: number, focalMm: number): number {
  if (focusMm >= hyperfocalMm) return Number.POSITIVE_INFINITY;
  const denom = hyperfocalMm - focusMm;
  if (denom <= 0) return Number.POSITIVE_INFINITY;
  return (focusMm * (hyperfocalMm - focalMm)) / denom;
}

export function totalDof(nearMm: number, farMm: number): number {
  if (!Number.isFinite(farMm)) return Number.POSITIVE_INFINITY;
  return farMm - nearMm;
}

/**
 * Geometric image-plane blur diameter in mm for a point at distanceMm.
 * Thin-lens disc, not diffraction and not a Gaussian sigma.
 */
export function cocAt(distanceMm: number, focusMm: number, focalMm: number, fNumber: number): number {
  if (distanceMm <= 0 || fNumber <= 0 || focalMm <= 0) {
    throw new Error('distance, focal length and f-number must be positive');
  }
  if (focusMm <= focalMm) return Number.POSITIVE_INFINITY;
  return (focalMm * focalMm * Math.abs(distanceMm - focusMm)) / (fNumber * distanceMm * (focusMm - focalMm));
}

/** Full angle of view, in degrees, across a frame dimension of frameMm. */
export function fieldOfViewDeg(focalMm: number, frameMm: number): number {
  if (focalMm <= 0 || frameMm <= 0) {
    throw new Error('focal length and frame size must be positive');
  }
  return (2 * Math.atan(frameMm / (2 * focalMm)) * 180) / Math.PI;
}

export function isSensorId(value: string): value is SensorId {
  return Object.prototype.hasOwnProperty.call(SENSORS, value);
}

export function compute(focalMm: number, fNumber: number, focusMm: number, sensorId: string = 'full-frame'): DofResult {
  if (!isSensorId(sensorId)) throw new Error(`unknown sensor: ${sensorId}`);
  if (focusMm <= focalMm) throw new Error('focus distance must be greater than focal length');
  const sensor = SENSORS[sensorId];
  const c = cocLimit(sensor.w, sensor.h);
  const hyper = hyperfocal(focalMm, fNumber, c);
  const near = nearLimit(focusMm, hyper, focalMm);
  const far = farLimit(focusMm, hyper, focalMm);
  return {
    sensor_id: sensorId,
    sensor_label: sensor.label,
    sensor_w: sensor.w,
    sensor_h: sensor.h,
    coc_limit_mm: c,
    focal_mm: focalMm,
    f_number: fNumber,
    focus_mm: focusMm,
    hyperfocal_mm: hyper,
    near_mm: near,
    far_mm: far,
    total_mm: totalDof(near, far),
    fov_h_deg: fieldOfViewDeg(focalMm, sensor.w),
    fov_v_deg: fieldOfViewDeg(focalMm, sensor.h),
  };
}

export function formatDistance(mm: number, digits = 2): string {
  if (!Number.isFinite(mm)) return 'infinity';
  if (mm < 0) return 'n/a';
  const metres = mm / 1000;
  if (metres < 0.01) return `${mm.toFixed(1)} mm`;
  if (metres < 1) return `${(metres * 100).toFixed(digits)} cm`;
  if (metres < 10) return `${metres.toFixed(digits + 1)} m`;
  if (metres < 100) return `${metres.toFixed(digits)} m`;
  return `${metres.toFixed(0)} m`;
}

const NAMED_STOPS = [1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16, 22];

export function formatFstop(fNumber: number): string {
  for (const stop of NAMED_STOPS) {
    if (Math.abs(fNumber - stop) < 0.05) return `f/${stop}`;
  }
  return `f/${fNumber.toFixed(1)}`;
}

export function fstopFromT(t: number): number {
  return APERTURE.min * Math.pow(APERTURE.max / APERTURE.min, t / 100);
}

export function tFromFstop(fNumber: number): number {
  return (Math.log(fNumber / APERTURE.min) / Math.log(APERTURE.max / APERTURE.min)) * 100;
}

export function distFromT(t: number): number {
  return DISTANCE_M.min * Math.pow(DISTANCE_M.max / DISTANCE_M.min, t / 100);
}

export function tFromDist(metres: number): number {
  const clamped = Math.min(DISTANCE_M.max, Math.max(DISTANCE_M.min, metres));
  const t = (Math.log(clamped / DISTANCE_M.min) / Math.log(DISTANCE_M.max / DISTANCE_M.min)) * 100;
  return Math.min(100, Math.max(0, t));
}

/** Full-frame diagonal over this sensor's diagonal. */
export function cropFactor(sensorId: SensorId): number {
  const sensor = SENSORS[sensorId];
  return diagonal(36, 24) / diagonal(sensor.w, sensor.h);
}

/**
 * f-number times crop factor. This is the full-frame depth-of-field
 * equivalent for the same angle of view, not a change in exposure.
 */
export function equivalentFNumber(fNumber: number, sensorId: SensorId): number {
  if (fNumber <= 0) throw new Error('f-number must be positive');
  return fNumber * cropFactor(sensorId);
}

export function focusShares(focusMm: number, nearMm: number, farMm: number): { frontMm: number; rearMm: number } {
  return {
    frontMm: Math.max(0, focusMm - nearMm),
    rearMm: Number.isFinite(farMm) ? Math.max(0, farMm - focusMm) : Number.POSITIVE_INFINITY,
  };
}

export function clampFocusMetres(metres: number): number {
  return Math.min(DISTANCE_M.max, Math.max(DISTANCE_M.min, metres));
}

export function clampFocalMm(focalMm: number): number {
  return Math.min(135, Math.max(24, focalMm));
}

export function clampFNumber(fNumber: number): number {
  return Math.min(APERTURE.max, Math.max(APERTURE.min, fNumber));
}

/** Keep subject magnification when focal length changes. s scales with f. */
export function holdFrameDistance(prevFocalMm: number, nextFocalMm: number, focusMetres: number): number {
  if (prevFocalMm <= 0) return clampFocusMetres(focusMetres);
  return clampFocusMetres(focusMetres * (nextFocalMm / prevFocalMm));
}

/** Relative nearness, 0 far to 1 near, onto the study's distance range. */
export function metresFromRelativeDepth(nearness: number): number {
  const t = Math.min(1, Math.max(0, nearness));
  return DISTANCE_M.max * Math.pow(DISTANCE_M.min / DISTANCE_M.max, t);
}

export function diffractionLikely(fNumber: number): boolean {
  return fNumber >= 11;
}

/** Odd box widths whose combined blur matches a Gaussian of this sigma. */
export function boxesForGauss(sigma: number, passes = 3): number[] {
  const wIdeal = Math.sqrt((12 * sigma * sigma) / passes + 1);
  let lower = Math.floor(wIdeal);
  if (lower % 2 === 0) lower -= 1;
  if (lower < 1) lower = 1;
  const upper = lower + 2;
  const ideal = (12 * sigma * sigma - passes * lower * lower - 4 * passes * lower - 3 * passes) / (-4 * lower - 4);
  const narrow = Math.round(ideal);
  const sizes: number[] = [];
  for (let i = 0; i < passes; i++) sizes.push(i < narrow ? lower : upper);
  return sizes;
}

/** Standard deviation of successive box blurs, in pixels. */
export function sigmaOfBoxes(widths: number[]): number {
  let variance = 0;
  for (const width of widths) variance += (width * width - 1) / 12;
  return Math.sqrt(Math.max(0, variance));
}

/**
 * How far to shrink a bitmap before the box blur. The reduced copy is
 * blurred by sigma divided by this factor and scaled back, so the spread
 * keeps growing with the CSS blur() sigma instead of stalling at a step cap.
 */
export function blurDownsampleFactor(sigma: number): number {
  if (!Number.isFinite(sigma) || sigma <= 0) return 1;
  return Math.max(1, sigma / 2);
}

/** On-screen sigma of that reduced box blur, before the sampler's own soften. */
export function fallbackBlurSigma(sigma: number): number {
  const factor = blurDownsampleFactor(sigma);
  const reduced = Math.max(0.5, sigma / factor);
  return sigmaOfBoxes(boxesForGauss(reduced)) * factor;
}

/** Screen blur is capped so a far layer cannot request an unbounded kernel. */
export const SCENE_BLUR_CAP = 56;
export const SCENE_BLUR_GAIN = 2;

/**
 * Pixel radius of the stand-in blur for a subject at distM. The integer
 * bucket of this radius, not the f-stop or the focus distance, is what a
 * repeated slider step can reuse.
 */
export function sceneBlurRadius(
  distM: number,
  focusM: number,
  focalMm: number,
  fNumber: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
): number {
  const coc = cocAt(distM * 1000, focusM * 1000, focalMm, fNumber);
  const scale = Math.max(viewW / sensorW, viewH / sensorH);
  const cap = SCENE_BLUR_CAP * (viewW / 960);
  if (!Number.isFinite(coc)) return cap;
  const radius = ((coc * scale) / 2) * SCENE_BLUR_GAIN;
  if (radius < 0.4) return 0;
  return Math.min(cap, radius);
}

/** Integer blur radius. Sub-pixel radii share the sharp frame. */
export function blurBucket(radius: number): number {
  if (!Number.isFinite(radius) || radius < 0.35) return 0;
  return Math.round(radius);
}

/**
 * Cache identity for one blurred layer. Focal length and sensor change the
 * drawing. The bucket already covers f-stop and focus distance, so those
 * stay out of the key and a small slider step can reuse the frame.
 */
export function blurCacheKey(
  id: string,
  sensor: string,
  focalMm: number,
  viewW: number,
  viewH: number,
  radius: number,
): string {
  return [id, sensor, focalMm.toFixed(2), viewW, viewH, blurBucket(radius)].join(':');
}

/**
 * Read or fill one cache entry. A hit moves the entry to the newest end,
 * so the cap drops the frame that has gone longest unused. A miss that
 * produces nothing is not stored. `hit` is false when the producer ran.
 */
export function cachedBlur<T>(
  cache: Map<string, T>,
  key: string,
  limit: number,
  miss: () => T | null,
): { value: T | null; hit: boolean } {
  const found = cache.get(key);
  if (found !== undefined) {
    cache.delete(key);
    cache.set(key, found);
    return { value: found, hit: true };
  }
  const value = miss();
  if (value === null) return { value: null, hit: false };
  cache.set(key, value);
  while (cache.size > limit) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  return { value, hit: false };
}

export const LAYER_DISTANCE_M = [1.5, 2.2, 4, 7, 10, 18, 50] as const;

/** Move to the next layer in the list. One step, from the nearest layer. */
export function adjacentLayer(metres: number, direction: -1 | 1): number {
  let index = 0;
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < LAYER_DISTANCE_M.length; i++) {
    const delta = Math.abs(LAYER_DISTANCE_M[i] - metres);
    if (delta < best) {
      best = delta;
      index = i;
    }
  }
  const next = Math.min(LAYER_DISTANCE_M.length - 1, Math.max(0, index + direction));
  return LAYER_DISTANCE_M[next];
}

export interface LensState {
  focal: number;
  fstop: number;
  focus: number;
  sensor: SensorId;
  hold: boolean;
}

export const DEFAULT_LENS: LensState = {
  focal: 50,
  fstop: 2,
  focus: 4,
  sensor: 'full-frame',
  hold: false,
};

export type LensAction =
  | { type: 'aperture'; fstop: number }
  | { type: 'focal'; focal: number }
  | { type: 'focus'; focus: number }
  | { type: 'sensor'; sensor: SensorId }
  | { type: 'hold'; hold: boolean }
  | { type: 'hyperfocal' }
  | { type: 'reset' };

/** Focus stays canonical unless the action itself sets distance. */
export function reduceLens(state: LensState, action: LensAction): LensState {
  switch (action.type) {
    case 'aperture':
      return { ...state, fstop: clampFNumber(action.fstop) };
    case 'focal': {
      const focal = clampFocalMm(action.focal);
      const focus = state.hold ? holdFrameDistance(state.focal, focal, state.focus) : state.focus;
      return { ...state, focal, focus };
    }
    case 'focus':
      return { ...state, focus: clampFocusMetres(action.focus) };
    case 'sensor':
      return { ...state, sensor: action.sensor };
    case 'hold':
      return { ...state, hold: action.hold };
    case 'hyperfocal': {
      const focusMm = Math.max(state.focus * 1000, state.focal + 1);
      const result = compute(state.focal, state.fstop, focusMm, state.sensor);
      return { ...state, focus: clampFocusMetres(result.hyperfocal_mm / 1000) };
    }
    case 'reset':
      return { ...DEFAULT_LENS };
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}
