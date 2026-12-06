// The plane of focus study. Paints only when a control changes.
// Positions are CSS variables set with CSSOM setProperty (style-src is
// 'self'; style-src-attr allows the custom properties). No debug handle
// is attached to window. Listeners abort on the next page-load so a view
// transition cannot stack them.
import {
  type DofResult,
  type LensAction,
  type LensState,
  type Sensor,
  type SensorId,
  DEFAULT_LENS,
  SENSORS,
  adjacentLayer,
  blurBucket,
  blurCacheKey,
  cachedBlur,
  blurDownsampleFactor,
  boxesForGauss,
  cocAt,
  compute,
  diffractionLikely,
  distFromT,
  equivalentFNumber,
  focusShares,
  formatDistance,
  formatFstop,
  fstopFromT,
  isSensorId,
  metresFromRelativeDepth,
  reduceLens,
  sceneBlurRadius,
  tFromDist,
  tFromFstop,
} from '../utils/dof';
import { hitScene } from '../utils/dof-hit';

const YCAM = 0.92;
const PAD = 80;
const BLUR_CACHE_LIMIT = 80;
const IVORY = [244, 234, 222] as const;

interface Layer {
  id: string;
  z: number;
  label: string;
  short: string;
}

const LAYERS: readonly Layer[] = [
  { id: 'hills', z: 50, label: 'Hills', short: '50 m' },
  { id: 'trees', z: 18, label: 'Trees', short: '18 m' },
  { id: 'colonnade', z: 10, label: 'Colonnade', short: '10 m' },
  { id: 'arch', z: 7, label: 'Arch', short: '7 m' },
  { id: 'figure', z: 4, label: 'Figure', short: '4 m' },
  { id: 'chair', z: 2.2, label: 'Chair', short: '2.2 m' },
  { id: 'glass', z: 1.5, label: 'Glass', short: '1.5 m' },
];

const FLOOR = [1.5, 2.2, 4, 7, 12, 18, 50];
const DRAW = ['hills', 'trees', 'colonnade', 'arch', 'figure', 'chair', 'glass'] as const;

const LIGHTS: readonly { x: number; y: number; z: number }[] = [
  { x: -0.28, y: 1.02, z: 1.5 },
  { x: -4.5, y: 2.7, z: 10 },
  { x: 4.5, y: 2.7, z: 10 },
  { x: 9, y: 6, z: 18 },
];

let abort: AbortController | null = null;
let resizeObs: ResizeObserver | null = null;
let announceTimer = 0;

function must<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`plane of focus: missing ${selector}`);
  return el;
}

function detectBlur(context: CanvasRenderingContext2D): boolean {
  if (typeof context.filter !== 'string') return false;
  const previous = context.filter;
  try {
    context.filter = 'blur(2px)';
    const ok = context.filter.includes('blur');
    context.filter = previous || 'none';
    return ok;
  } catch {
    context.filter = 'none';
    return false;
  }
}

function blurHorizontal(src: Float32Array, dst: Float32Array, width: number, height: number, radius: number, vertical: boolean): void {
  const span = radius + radius + 1;
  const lines = vertical ? width : height;
  const length = vertical ? height : width;
  for (let line = 0; line < lines; line++) {
    for (let channel = 0; channel < 4; channel++) {
      const at = (index: number): number => {
        const clamped = Math.min(length - 1, Math.max(0, index));
        const x = vertical ? line : clamped;
        const y = vertical ? clamped : line;
        return (y * width + x) * 4 + channel;
      };
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += src[at(i)] ?? 0;
      for (let i = 0; i < length; i++) {
        dst[at(i)] = sum / span;
        sum += (src[at(i + radius + 1)] ?? 0) - (src[at(i - radius)] ?? 0);
      }
    }
  }
}

function blurImage(image: ImageData, sigma: number): ImageData {
  const { width, height } = image;
  const count = width * height;
  const pixels = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const alpha = (image.data[i * 4 + 3] ?? 0) / 255;
    pixels[i * 4] = (image.data[i * 4] ?? 0) * alpha;
    pixels[i * 4 + 1] = (image.data[i * 4 + 1] ?? 0) * alpha;
    pixels[i * 4 + 2] = (image.data[i * 4 + 2] ?? 0) * alpha;
    pixels[i * 4 + 3] = image.data[i * 4 + 3] ?? 0;
  }
  const scratch = new Float32Array(pixels.length);
  for (const box of boxesForGauss(Math.max(0.5, sigma))) {
    const radius = (box - 1) / 2;
    blurHorizontal(pixels, scratch, width, height, radius, false);
    blurHorizontal(scratch, pixels, width, height, radius, true);
  }
  const next = new ImageData(width, height);
  for (let i = 0; i < count; i++) {
    const alpha = pixels[i * 4 + 3] ?? 0;
    const scale = alpha > 0.5 ? 255 / alpha : 0;
    next.data[i * 4] = Math.max(0, Math.min(255, (pixels[i * 4] ?? 0) * scale));
    next.data[i * 4 + 1] = Math.max(0, Math.min(255, (pixels[i * 4 + 1] ?? 0) * scale));
    next.data[i * 4 + 2] = Math.max(0, Math.min(255, (pixels[i * 4 + 2] ?? 0) * scale));
    next.data[i * 4 + 3] = Math.max(0, Math.min(255, alpha));
  }
  return next;
}

/**
 * Same standard deviation as canvas filter blur(px). Large radii are
 * blurred on a reduced copy and scaled back, so the spread still tracks
 * the filter instead of stalling at a downsample step.
 */
function gaussianBlur(src: HTMLCanvasElement, sigma: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const dest = out.getContext('2d');
  if (!dest || sigma < 0.5) {
    dest?.drawImage(src, 0, 0);
    return out;
  }
  const factor = blurDownsampleFactor(sigma);
  const width = Math.max(1, Math.round(src.width / factor));
  const height = Math.max(1, Math.round(src.height / factor));
  const small = document.createElement('canvas');
  small.width = width;
  small.height = height;
  const smallCtx = small.getContext('2d', { willReadFrequently: true });
  if (!smallCtx) {
    dest.drawImage(src, 0, 0);
    return out;
  }
  smallCtx.imageSmoothingEnabled = true;
  smallCtx.drawImage(src, 0, 0, width, height);
  const blurred = blurImage(smallCtx.getImageData(0, 0, width, height), sigma / factor);
  smallCtx.putImageData(blurred, 0, 0);
  dest.imageSmoothingEnabled = true;
  dest.drawImage(small, 0, 0, src.width, src.height);
  return out;
}

function barPos(meters: number): number {
  const lo = Math.log(0.45);
  const hi = Math.log(70);
  if (!Number.isFinite(meters)) return 100;
  if (meters <= 0) return 0;
  return Math.min(99.2, Math.max(0.8, ((Math.log(meters) - lo) / (hi - lo)) * 100));
}

function init(): void {
  abort?.abort();
  abort = null;
  resizeObs?.disconnect();
  resizeObs = null;
  window.clearTimeout(announceTimer);

  const root = document.querySelector<HTMLElement>('[data-pof]');
  if (!root) return;
  const canvas = root.querySelector<HTMLCanvasElement>('#scene');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  abort = new AbortController();
  const { signal } = abort;

  let W = canvas.width;
  let H = canvas.height;
  const blurOk = detectBlur(ctx);
  const filterNote = root.querySelector<HTMLElement>('#pof-filter-note');
  if (filterNote) filterNote.hidden = blurOk;

  let state: LensState = { ...DEFAULT_LENS };
  let blades: number | 'round' = 'round';
  const blurCache = new Map<string, HTMLCanvasElement>();
  let reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dirtyGeom = true;
  let lastAnnounce = '';
  const buffers: Record<string, HTMLCanvasElement> = {};
  const floorBuf: Record<string, HTMLCanvasElement> = {};

  const aperture = must<HTMLInputElement>(root, '#aperture');
  const focal = must<HTMLInputElement>(root, '#focal');
  const distance = must<HTMLInputElement>(root, '#distance');
  const form = must<HTMLFormElement>(root, '#form');
  const reset = must<HTMLButtonElement>(root, '#reset');
  const live = must<HTMLElement>(root, '#live');
  const track = must<HTMLElement>(root, '#barTrack');
  const hyperMark = must<HTMLElement>(root, '#barHyper');
  const chips = must<HTMLElement>(root, '#barChips');

  const sensorOf = (id: SensorId): Sensor => SENSORS[id];

  const sensorScale = (sensor: Sensor): number => Math.max(W / sensor.w, H / sensor.h);

  const project = (x: number, y: number, z: number, f: number, sensor: Sensor): [number, number] => {
    const sc = sensorScale(sensor);
    return [W / 2 + ((f * x) / z) * sc, H / 2 - ((f * (y - YCAM)) / z) * sc];
  };

  const ppm = (z: number, f: number, sensor: Sensor): number => (f / z) * sensorScale(sensor);

  const rgba = (rgb: readonly [number, number, number], a: number): string =>
    `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  const makeBuf = (): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = W + PAD * 2;
    c.height = H + PAD * 2;
    return c;
  };

  const gtx = (c: HTMLCanvasElement): CanvasRenderingContext2D => {
    const g = c.getContext('2d');
    if (!g) throw new Error('plane of focus: buffer context missing');
    g.setTransform(1, 0, 0, 1, PAD, PAD);
    return g;
  };

  const drawSky = (g: CanvasRenderingContext2D): void => {
    const lg = g.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, '#181818');
    lg.addColorStop(0.55, '#101010');
    lg.addColorStop(1, '#0a0a0a');
    g.fillStyle = lg;
    g.fillRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2);
  };

  const drawHills = (g: CanvasRenderingContext2D, f: number, sensor: Sensor): void => {
    const z = 50;
    const p = (x: number, y: number) => project(x, y, z, f, sensor);
    const ridge = (pts: [number, number][], alpha: number) => {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
      g.fillStyle = rgba(IVORY, alpha);
      g.fill();
    };
    ridge([p(-80, 0), p(-30, 8), p(0, 4), p(40, 10), p(80, 0)], 0.1);
    ridge([p(-80, 0), p(-50, 4), p(-10, 2.2), p(20, 5), p(80, 0)], 0.07);
  };

  const treeAt = (g: CanvasRenderingContext2D, x: number, z: number, h: number, f: number, sensor: Sensor): void => {
    const base = project(x, 0, z, f, sensor);
    const top = project(x, h, z, f, sensor);
    const trunk = Math.max(1, ppm(z, f, sensor) * 0.08);
    const crown = ppm(z, f, sensor) * h * 0.28;
    g.strokeStyle = rgba(IVORY, 0.4);
    g.lineWidth = trunk;
    g.beginPath();
    g.moveTo(base[0], base[1]);
    g.lineTo(top[0], (base[1] + top[1]) / 2);
    g.stroke();
    g.fillStyle = rgba(IVORY, 0.14);
    g.beginPath();
    g.moveTo(top[0], top[1]);
    g.lineTo(top[0] + crown, base[1] - (base[1] - top[1]) * 0.15);
    g.lineTo(top[0] - crown, base[1] - (base[1] - top[1]) * 0.15);
    g.closePath();
    g.fill();
    g.strokeStyle = rgba(IVORY, 0.3);
    g.lineWidth = 1;
    g.stroke();
  };

  const drawTrees = (g: CanvasRenderingContext2D, f: number, sensor: Sensor): void => {
    const specs: [number, number][] = [[-11, 12], [-7, 9], [-3.5, 14], [1.2, 11], [5.5, 15], [9, 10], [13, 13]];
    for (const t of specs) treeAt(g, t[0], 18, t[1], f, sensor);
  };

  const drawColonnade = (g: CanvasRenderingContext2D, f: number, sensor: Sensor): void => {
    const z = 10;
    const xs = [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5];
    for (const x of xs) {
      const b = project(x, 0, z, f, sensor);
      const t = project(x, 3.4, z, f, sensor);
      const k = Math.max(2, ppm(z, f, sensor) * 0.22);
      g.fillStyle = rgba(IVORY, 0.13);
      g.fillRect(b[0] - k, t[1], k * 2, b[1] - t[1]);
      g.strokeStyle = rgba(IVORY, 0.42);
      g.lineWidth = 1;
      g.strokeRect(b[0] - k, t[1], k * 2, b[1] - t[1]);
      const capL = project(x - 0.28, 3.4, z, f, sensor);
      const capR = project(x + 0.28, 3.5, z, f, sensor);
      g.fillStyle = rgba(IVORY, 0.22);
      g.fillRect(capL[0], capR[1], capR[0] - capL[0], Math.max(2, ppm(z, f, sensor) * 0.12));
    }
    const L = project(-7.9, 3.5, z, f, sensor);
    const R = project(7.9, 3.65, z, f, sensor);
    g.fillStyle = rgba(IVORY, 0.12);
    g.fillRect(L[0], L[1], R[0] - L[0], Math.max(2, ppm(z, f, sensor) * 0.16));
  };

  const drawArch = (g: CanvasRenderingContext2D, f: number, sensor: Sensor): void => {
    const z = 7;
    const bl = project(-1.35, 0, z, f, sensor);
    const br = project(1.35, 0, z, f, sensor);
    const tl = project(-1.35, 2.15, z, f, sensor);
    const tr = project(1.35, 2.15, z, f, sensor);
    const peak = project(0, 3.4, z, f, sensor);
    const wall = Math.max(4, ppm(z, f, sensor) * 0.28);
    const strokeArch = (width: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(bl[0], bl[1]);
      g.lineTo(tl[0], tl[1]);
      g.quadraticCurveTo(peak[0], peak[1] - (tl[1] - peak[1]) * 0.15, tr[0], tr[1]);
      g.lineTo(br[0], br[1]);
      g.stroke();
    };
    strokeArch(wall, rgba(IVORY, 0.52));
    strokeArch(1, rgba(IVORY, 0.18));
  };

  const drawFigure = (g: CanvasRenderingContext2D, f: number, sensor: Sensor): void => {
    const z = 4;
    const k = ppm(z, f, sensor);
    const P = (x: number, y: number) => project(x, y, z, f, sensor);
    const head = P(0, 1.58);
    const neck = P(0, 1.44);
    const shL = P(-0.22, 1.38);
    const shR = P(0.22, 1.38);
    const hipL = P(-0.13, 0.9);
    const hipR = P(0.13, 0.9);
    const kL = P(-0.14, 0.48);
    const kR = P(0.16, 0.5);
    const fL = P(-0.15, 0.02);
    const fR = P(0.2, 0.02);
    const hL = P(-0.28, 0.72);
    const hR = P(0.3, 0.74);
    g.strokeStyle = rgba(IVORY, 0.82);
    g.lineWidth = Math.max(1.2, k * 0.04);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.arc(head[0], head[1], Math.max(3, k * 0.11), 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(neck[0], neck[1]);
    g.lineTo((shL[0] + shR[0]) / 2, (shL[1] + shR[1]) / 2);
    g.moveTo(shL[0], shL[1]);
    g.lineTo(shR[0], shR[1]);
    g.lineTo(hipR[0], hipR[1]);
    g.lineTo(hipL[0], hipL[1]);
    g.lineTo(shL[0], shL[1]);
    g.moveTo(shL[0], shL[1]);
    g.lineTo(hL[0], hL[1]);
    g.moveTo(shR[0], shR[1]);
    g.lineTo(hR[0], hR[1]);
    g.moveTo(hipL[0], hipL[1]);
    g.lineTo(kL[0], kL[1]);
    g.lineTo(fL[0], fL[1]);
    g.moveTo(hipR[0], hipR[1]);
    g.lineTo(kR[0], kR[1]);
    g.lineTo(fR[0], fR[1]);
    g.stroke();
    g.fillStyle = rgba(IVORY, 0.05);
    g.beginPath();
    g.moveTo(shL[0], shL[1]);
    g.lineTo(shR[0], shR[1]);
    g.lineTo(hipR[0], hipR[1]);
    g.lineTo(hipL[0], hipL[1]);
    g.closePath();
    g.fill();
  };

  const drawChair = (g: CanvasRenderingContext2D, f: number, sensor: Sensor): void => {
    const z = 2.2;
    const x = 0.55;
    const P = (dx: number, y: number) => project(x + dx, y, z, f, sensor);
    const seatL = P(-0.22, 0.46);
    const seatR = P(0.22, 0.46);
    const backT = P(-0.2, 0.95);
    const backB = P(-0.2, 0.46);
    const fl = P(-0.2, 0);
    const fr = P(0.2, 0);
    const top = P(-0.02, 0.92);
    const rearL = P(-0.18, 0.46);
    const rearR = P(0.18, 0.46);
    const footL = P(-0.12, 0);
    const footR = P(0.12, 0);
    g.strokeStyle = rgba(IVORY, 0.7);
    g.lineWidth = Math.max(1.1, ppm(z, f, sensor) * 0.035);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(seatL[0], seatL[1]);
    g.lineTo(seatR[0], seatR[1]);
    g.moveTo(backB[0], backB[1]);
    g.lineTo(backT[0], backT[1]);
    g.lineTo(top[0], top[1]);
    g.moveTo(seatL[0], seatL[1]);
    g.lineTo(fl[0], fl[1]);
    g.moveTo(seatR[0], seatR[1]);
    g.lineTo(fr[0], fr[1]);
    g.moveTo(rearL[0], rearL[1]);
    g.lineTo(footL[0], footL[1]);
    g.moveTo(rearR[0], rearR[1]);
    g.lineTo(footR[0], footR[1]);
    g.stroke();
  };

  const drawGlass = (g: CanvasRenderingContext2D, f: number, sensor: Sensor): void => {
    const z = 1.5;
    const x = -0.28;
    const P = (dx: number, y: number) => project(x + dx, y, z, f, sensor);
    const k = ppm(z, f, sensor);
    const top = 0.82;
    const pL = P(-0.09, 0);
    const pR = P(0.09, 0);
    const tL = P(-0.07, top);
    const tR = P(0.07, top);
    g.fillStyle = rgba(IVORY, 0.08);
    g.beginPath();
    g.moveTo(pL[0], pL[1]);
    g.lineTo(tL[0], tL[1]);
    g.lineTo(tR[0], tR[1]);
    g.lineTo(pR[0], pR[1]);
    g.closePath();
    g.fill();
    g.strokeStyle = rgba(IVORY, 0.55);
    g.lineWidth = Math.max(1.2, k * 0.012);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(pL[0], pL[1]);
    g.lineTo(tL[0], tL[1]);
    g.lineTo(tR[0], tR[1]);
    g.lineTo(pR[0], pR[1]);
    g.moveTo(tL[0], tL[1]);
    g.lineTo(tR[0], tR[1]);
    g.stroke();
    const brimL = P(-0.045, top + 0.26);
    const brimR = P(0.045, top + 0.26);
    const bowlL = P(-0.04, top + 0.16);
    const bowlR = P(0.04, top + 0.16);
    const stemT = P(0, top + 0.155);
    const stemB = P(0, top + 0.03);
    const footL = P(-0.04, top + 0.01);
    const footR = P(0.04, top + 0.01);
    const bowl = P(0, top + 0.12);
    g.strokeStyle = rgba(IVORY, 0.92);
    g.lineWidth = Math.max(1.2, k * 0.01);
    g.beginPath();
    g.moveTo(brimL[0], brimL[1]);
    g.lineTo(bowlL[0], bowlL[1]);
    g.quadraticCurveTo(bowl[0], bowl[1], bowlR[0], bowlR[1]);
    g.lineTo(brimR[0], brimR[1]);
    g.moveTo(stemT[0], stemT[1]);
    g.lineTo(stemB[0], stemB[1]);
    g.moveTo(footL[0], footL[1]);
    g.lineTo(footR[0], footR[1]);
    g.stroke();
    const px = x - 0.11;
    const leaves: [number, number][] = [[-0.06, 0.22], [0, 0.3], [0.05, 0.2], [-0.04, 0.16], [0.04, 0.15]];
    const Q = (dx: number, y: number) => project(px + dx, y, z, f, sensor);
    g.strokeStyle = rgba(IVORY, 0.62);
    g.lineWidth = Math.max(1, k * 0.008);
    const stem = Q(0, top - 0.02);
    for (const leaf of leaves) {
      const mid = Q(leaf[0] * 0.4, top + leaf[1] * 0.5);
      const tip = Q(leaf[0], top + leaf[1]);
      g.beginPath();
      g.moveTo(stem[0], stem[1]);
      g.quadraticCurveTo(mid[0], mid[1], tip[0], tip[1]);
      g.stroke();
    }
  };

  const drawFloorStrip = (g: CanvasRenderingContext2D, z0: number, z1: number, f: number, sensor: Sensor, alpha: number): void => {
    const bl = project(-30, 0, z1, f, sensor);
    const br = project(30, 0, z1, f, sensor);
    const fl = project(-30, 0, z0, f, sensor);
    const fr = project(30, 0, z0, f, sensor);
    g.beginPath();
    g.moveTo(bl[0], bl[1]);
    g.lineTo(br[0], br[1]);
    g.lineTo(fr[0], fr[1]);
    g.lineTo(fl[0], fl[1]);
    g.closePath();
    g.fillStyle = rgba(IVORY, alpha);
    g.fill();
    g.strokeStyle = rgba(IVORY, 0.12);
    g.lineWidth = 1;
    const joint = (x: number) => {
      const a = project(x, 0, z0, f, sensor);
      const b = project(x, 0, z1, f, sensor);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.stroke();
    };
    joint(-1.2);
    joint(1.2);
  };

  const drawFocusRibbon = (g: CanvasRenderingContext2D, f: number, sensor: Sensor, focusM: number): void => {
    const a = project(-8, 0, focusM, f, sensor);
    const b = project(8, 0, focusM, f, sensor);
    if (!Number.isFinite(a[0] + b[0])) return;
    g.strokeStyle = rgba(IVORY, reduce ? 0.85 : 0.95);
    g.lineWidth = reduce ? 2 : 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.stroke();
  };

  const painters: Record<(typeof DRAW)[number], (g: CanvasRenderingContext2D, f: number, sensor: Sensor) => void> = {
    hills: drawHills,
    trees: drawTrees,
    colonnade: drawColonnade,
    arch: drawArch,
    figure: drawFigure,
    chair: drawChair,
    glass: drawGlass,
  };

  const figures = (): DofResult => {
    const focusMm = Math.max(state.focus * 1000, state.focal + 1);
    return compute(state.focal, state.fstop, focusMm, state.sensor);
  };

  const rebuildGeom = (): void => {
    const f = state.focal;
    const sensor = sensorOf(state.sensor);
    drawSky(ctx);
    for (let i = 0; i < FLOOR.length; i++) {
      const z1 = FLOOR[i];
      const z0 = i === 0 ? 0.55 : FLOOR[i - 1];
      const c = floorBuf[z1] ?? (floorBuf[z1] = makeBuf());
      const g = gtx(c);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.setTransform(1, 0, 0, 1, PAD, PAD);
      drawFloorStrip(g, z0, z1, f, sensor, i % 2 === 0 ? 0.045 : 0.07);
    }
    for (const id of DRAW) {
      const c = buffers[id] ?? (buffers[id] = makeBuf());
      const g = gtx(c);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.setTransform(1, 0, 0, 1, PAD, PAD);
      painters[id](g, f, sensor);
    }
    dirtyGeom = false;
    blurCache.clear();
  };

  const blurPxFor = (distM: number, viewW = W, viewH = H): number => {
    const sensor = sensorOf(state.sensor);
    return sceneBlurRadius(distM, state.focus, state.focal, state.fstop, sensor.w, sensor.h, viewW, viewH);
  };

  const paintBlur = (buf: HTMLCanvasElement, radius: number): HTMLCanvasElement | null => {
    const bucket = blurBucket(radius);
    const out = document.createElement('canvas');
    out.width = buf.width;
    out.height = buf.height;
    if (bucket === 0) {
      out.getContext('2d')?.drawImage(buf, 0, 0);
      return out;
    }
    if (blurOk) {
      const g = out.getContext('2d');
      if (!g) return null;
      try {
        g.filter = `blur(${bucket}px)`;
        g.drawImage(buf, 0, 0);
        g.filter = 'none';
      } catch {
        return gaussianBlur(buf, bucket);
      }
      return out;
    }
    return gaussianBlur(buf, bucket);
  };

  const blurredSprite = (buf: HTMLCanvasElement, id: string, radius: number): HTMLCanvasElement => {
    const key = blurCacheKey(id, state.sensor, state.focal, W, H, radius);
    const frame = cachedBlur(blurCache, key, BLUR_CACHE_LIMIT, () => paintBlur(buf, radius));
    return frame.value ?? buf;
  };

  const blit = (buf: HTMLCanvasElement, id: string, blur: number): void => {
    const sprite = blurredSprite(buf, id, blur);
    ctx.filter = 'none';
    ctx.drawImage(sprite, -PAD, -PAD);
  };

  const drawBokeh = (x: number, y: number, radius: number): void => {
    const r = Math.max(1.1, radius);
    ctx.beginPath();
    if (blades === 'round' || r < 2) {
      ctx.arc(x, y, r, 0, Math.PI * 2);
    } else {
      const count = blades;
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
        const px = x + Math.cos(angle) * r;
        const py = y + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    const shade = ctx.createRadialGradient(x, y, r * 0.45, x, y, r);
    shade.addColorStop(0, 'rgba(244,234,222,0.28)');
    shade.addColorStop(0.7, 'rgba(244,234,222,0.5)');
    shade.addColorStop(1, 'rgba(244,234,222,0.95)');
    ctx.fillStyle = shade;
    ctx.fill();
  };

  const placeBar = (result: DofResult): void => {
    const nearP = barPos(result.near_mm / 1000);
    const farMeters = Number.isFinite(result.far_mm) ? result.far_mm / 1000 : Number.POSITIVE_INFINITY;
    const farP = barPos(farMeters);
    track.style.setProperty('--pof-near', `${nearP}%`);
    track.style.setProperty('--pof-span', `${Math.max(0.6, farP - nearP)}%`);
    track.style.setProperty('--pof-focus', `${barPos(state.focus)}%`);
    const hyperP = barPos(result.hyperfocal_mm / 1000);
    track.style.setProperty('--pof-hyper', `${hyperP}%`);
    hyperMark.hidden = hyperP > 99;
  };

  const setText = (selector: string, text: string): void => {
    const el = root.querySelector<HTMLElement>(selector);
    if (el) el.textContent = text;
  };

  const syncDiagrams = (result: DofResult): void => {
    const disc = document.querySelector<SVGLineElement>('#cocDisc');
    const sensorLine = document.querySelector<SVGLineElement>('#cocSensor');
    const focusLine = document.querySelector<SVGLineElement>('#cocFocus');
    const curve = document.querySelector<SVGPolylineElement>('#cocCurveLine');
    const curveFocus = document.querySelector<SVGLineElement>('#cocCurveFocus');
    const sample = Math.min(60, Math.max(0.5, state.focus * 2));
    const coc = cocAt(sample * 1000, result.focus_mm, result.focal_mm, result.f_number);
    const spread = Math.min(36, 4 + (Number.isFinite(coc) ? coc / Math.max(0.01, result.coc_limit_mm) : 20) * 8);
    if (disc && sensorLine && focusLine) {
      sensorLine.setAttribute('x1', String(214));
      sensorLine.setAttribute('x2', String(214));
      disc.setAttribute('x1', String(214));
      disc.setAttribute('x2', String(214));
      disc.setAttribute('y1', String(90 - spread));
      disc.setAttribute('y2', String(90 + spread));
      focusLine.setAttribute('x1', '168');
      focusLine.setAttribute('x2', '168');
    }
    if (curve) {
      const parts: string[] = [];
      for (let i = 0; i <= 40; i++) {
        const metres = 0.5 * Math.pow(60 / 0.5, i / 40);
        const blur = cocAt(metres * 1000, result.focus_mm, result.focal_mm, result.f_number);
        const x = 8 + (i / 40) * 304;
        const y = 128 - Math.min(116, (Number.isFinite(blur) ? blur : result.coc_limit_mm * 12) / Math.max(0.02, result.coc_limit_mm) * 18);
        parts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
      curve.setAttribute('points', parts.join(' '));
    }
    if (curveFocus) {
      const t = Math.log(state.focus / 0.5) / Math.log(60 / 0.5);
      const x = 8 + Math.min(1, Math.max(0, t)) * 304;
      curveFocus.setAttribute('x1', x.toFixed(1));
      curveFocus.setAttribute('x2', x.toFixed(1));
    }
  };

  const updateReadouts = (result: DofResult): void => {
    const share = focusShares(result.focus_mm, result.near_mm, result.far_mm);
    const equiv = equivalentFNumber(result.f_number, state.sensor);
    setText('#outNear', formatDistance(result.near_mm));
    setText('#outFocus', formatDistance(result.focus_mm));
    setText('#outFar', formatDistance(result.far_mm));
    setText('#outTotal', formatDistance(result.total_mm));
    setText('#outHyper', formatDistance(result.hyperfocal_mm));
    setText('#outFront', formatDistance(share.frontMm));
    setText('#outRear', formatDistance(share.rearMm));
    setText('#valAperture', formatFstop(state.fstop));
    setText('#valFocal', `${Math.round(state.focal)} mm`);
    setText('#valDistance', formatDistance(state.focus * 1000));
    setText('#valEquiv', formatFstop(equiv));
    setText('#spinAperture', formatFstop(state.fstop));
    setText('#spinFocal', `${Math.round(state.focal)} mm`);
    setText('#spinFocus', formatDistance(state.focus * 1000));
    setText('#spinNear', formatDistance(result.near_mm));
    setText('#spinFar', formatDistance(result.far_mm));
    aperture.setAttribute('aria-valuetext', formatFstop(state.fstop));
    focal.setAttribute('aria-valuetext', `${Math.round(state.focal)} millimetres`);
    distance.setAttribute('aria-valuetext', formatDistance(state.focus * 1000));
    const spinA = root.querySelector<HTMLElement>('#spinAperture');
    const spinF = root.querySelector<HTMLElement>('#spinFocal');
    const spinD = root.querySelector<HTMLElement>('#spinFocus');
    spinA?.setAttribute('aria-valuetext', formatFstop(state.fstop));
    spinF?.setAttribute('aria-valuetext', `${Math.round(state.focal)} millimetres`);
    spinD?.setAttribute('aria-valuetext', formatDistance(state.focus * 1000));
    const diffraction = root.querySelector<HTMLElement>('#diffractionNote');
    if (diffraction) diffraction.hidden = !diffractionLikely(state.fstop);
    placeBar(result);
    syncDiagrams(result);
    const setting = `Focus at ${formatDistance(result.focus_mm)}, sharp from ${formatDistance(result.near_mm)} to ${formatDistance(result.far_mm)}, on ${result.sensor_label} at ${Math.round(result.focal_mm)} millimetres, ${formatFstop(result.f_number)}.`;
    setText('#sceneSetting', setting);
    root.querySelector('#bar')?.setAttribute(
      'aria-label',
      `Acceptable sharpness from ${formatDistance(result.near_mm)} to ${formatDistance(result.far_mm)}. Hyperfocal ${formatDistance(result.hyperfocal_mm)}.`,
    );
    for (const btn of root.querySelectorAll<HTMLButtonElement>('.pof-chip')) {
      btn.setAttribute('aria-pressed', String(Math.abs(Number(btn.dataset.z) - state.focus) < 0.02));
    }
  };

  const resizeCanvas = (): void => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(2, rect.width);
    const cssH = Math.max(2, rect.height || (cssW * 2) / 3);
    const bw = Math.max(2, Math.round(cssW * dpr));
    const bh = Math.max(2, Math.round(cssH * dpr));
    if (bw === W && bh === H) return;
    canvas.width = bw;
    canvas.height = bh;
    W = bw;
    H = bh;
    dirtyGeom = true;
    blurCache.clear();
    for (const key of Object.keys(buffers)) delete buffers[key];
    for (const key of Object.keys(floorBuf)) delete floorBuf[key];
  };

  const paintScene = (): void => {
    try {
      resizeCanvas();
      if (dirtyGeom) rebuildGeom();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.filter = 'none';
      drawSky(ctx);
      for (let i = FLOOR.length - 1; i >= 0; i--) {
        const z = FLOOR[i];
        const zMid = i === 0 ? z : (FLOOR[i - 1] + z) / 2;
        const buf = floorBuf[z];
        if (buf) blit(buf, `floor-${z}`, blurPxFor(zMid));
      }
      for (const id of DRAW) {
        const layer = LAYERS.find((item) => item.id === id);
        const buf = buffers[id];
        if (layer && buf) blit(buf, id, blurPxFor(layer.z));
      }
      ctx.filter = 'none';
      const sensor = sensorOf(state.sensor);
      for (const light of LIGHTS) {
        const point = project(light.x, light.y, light.z, state.focal, sensor);
        drawBokeh(point[0], point[1], blurPxFor(light.z));
      }
      drawFocusRibbon(ctx, state.focal, sensor, state.focus);
    } catch {
      // Numbers still move if the canvas blur path throws.
    }
  };

  let paintPhoto = (): void => {};
  let raf = 0;
  const schedulePaint = (): void => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      paintScene();
      paintPhoto();
    });
  };

  const sync = (): void => {
    aperture.value = String(tFromFstop(state.fstop));
    focal.value = String(Math.round(state.focal));
    distance.value = String(tFromDist(state.focus));
    root.querySelectorAll<HTMLInputElement>('input[name="sensor"]').forEach((el) => {
      el.checked = el.value === state.sensor;
    });
    root.querySelectorAll<HTMLInputElement>('input[name="blades"]').forEach((el) => {
      el.checked = el.value === String(blades);
    });
    const hold = root.querySelector<HTMLInputElement>('#holdFrame');
    if (hold) hold.checked = state.hold;
  };

  const queueAnnounce = (): void => {
    window.clearTimeout(announceTimer);
    announceTimer = window.setTimeout(() => {
      const result = figures();
      const msg = `${formatFstop(result.f_number)}, ${Math.round(result.focal_mm)} millimetres, focus ${formatDistance(result.focus_mm)}, ${result.sensor_label}. Near ${formatDistance(result.near_mm)}, far ${formatDistance(result.far_mm)}.`;
      if (msg === lastAnnounce) return;
      lastAnnounce = msg;
      live.textContent = msg;
    }, 400);
  };

  const apply = (action: LensAction): void => {
    const next = reduceLens(state, action);
    if (next.focal !== state.focal || next.sensor !== state.sensor) dirtyGeom = true;
    state = next;
    sync();
    updateReadouts(figures());
    schedulePaint();
  };

  const layoutChips = (buttons: HTMLButtonElement[]): void => {
    const width = chips.clientWidth;
    if (width < 1) return;
    const draft = buttons.map((btn) => {
      const z = Number(btn.dataset.z);
      const w = Math.max(44, btn.offsetWidth);
      const center = Math.min(width - w / 2, Math.max(w / 2, (barPos(z) / 100) * width));
      return { btn, left: center - w / 2, w, row: 0 };
    });
    draft.sort((a, b) => a.left - b.left);
    const rowRights: number[] = [];
    for (const item of draft) {
      let row = 0;
      while (row < rowRights.length && item.left < rowRights[row] + 8) row += 1;
      item.row = row;
      rowRights[row] = item.left + item.w;
    }
    chips.style.setProperty('--pof-chip-rows', String(Math.max(1, rowRights.length)));
    for (const item of draft) {
      item.btn.style.setProperty('--pof-chip-x', `${item.left}px`);
      item.btn.style.setProperty('--pof-chip-row', String(item.row));
    }
  };

  chips.replaceChildren();
  const buttons: HTMLButtonElement[] = [];
  const ordered = [...LAYERS].sort((a, b) => a.z - b.z);
  for (const layer of ordered) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pof-chip';
    btn.textContent = layer.short;
    btn.dataset.z = String(layer.z);
    btn.setAttribute('aria-label', `Focus at the ${layer.label}, ${layer.short}`);
    btn.addEventListener('click', () => {
      apply({ type: 'focus', focus: layer.z });
      queueAnnounce();
    }, { signal });
    chips.append(btn);
    buttons.push(btn);
  }

  let chipStep = false;
  chips.addEventListener('keydown', (event) => {
    if (chipStep) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.classList.contains('pof-chip')) return;
    event.preventDefault();
    const direction: -1 | 1 = event.key === 'ArrowRight' ? 1 : -1;
    const next = adjacentLayer(Number(target.dataset.z), direction);
    chipStep = true;
    apply({ type: 'focus', focus: next });
    queueAnnounce();
    buttons.find((item) => Number(item.dataset.z) === next)?.focus();
    chipStep = false;
  }, { signal });

  const layout = (): void => layoutChips(buttons);
  layout();
  resizeObs = new ResizeObserver(() => {
    layout();
    schedulePaint();
  });
  resizeObs.observe(chips);
  resizeObs.observe(canvas);
  void document.fonts.ready.then(() => {
    if (signal.aborted) return;
    layout();
  });

  aperture.addEventListener('input', () => {
    apply({ type: 'aperture', fstop: fstopFromT(parseFloat(aperture.value)) });
  }, { signal });
  focal.addEventListener('input', () => {
    apply({ type: 'focal', focal: parseFloat(focal.value) });
  }, { signal });
  distance.addEventListener('input', () => {
    apply({ type: 'focus', focus: distFromT(parseFloat(distance.value)) });
  }, { signal });
  for (const control of [aperture, focal, distance]) {
    control.addEventListener('change', () => queueAnnounce(), { signal });
  }
  form.addEventListener('change', () => {
    const selected = root.querySelector<HTMLInputElement>('input[name="sensor"]:checked');
    if (selected && isSensorId(selected.value) && selected.value !== state.sensor) {
      apply({ type: 'sensor', sensor: selected.value });
    }
    const blade = root.querySelector<HTMLInputElement>('input[name="blades"]:checked');
    if (blade) {
      const nextBlades = blade.value === 'round' ? 'round' : Number(blade.value);
      if (nextBlades !== blades) {
        blades = nextBlades;
        schedulePaint();
      }
    }
    queueAnnounce();
  }, { signal });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
  }, { signal });
  reset.addEventListener('click', () => {
    blades = 'round';
    dirtyGeom = true;
    apply({ type: 'reset' });
    queueAnnounce();
  }, { signal });
  root.querySelector<HTMLButtonElement>('#hyperfocal')?.addEventListener('click', () => {
    apply({ type: 'hyperfocal' });
    queueAnnounce();
  }, { signal });
  root.querySelector<HTMLInputElement>('#holdFrame')?.addEventListener('change', (event) => {
    apply({ type: 'hold', hold: (event.target as HTMLInputElement).checked });
  }, { signal });

  let activePointer: number | null = null;
  let releaseDrag: ((announce: boolean) => void) | null = null;
  window.addEventListener('blur', () => {
    releaseDrag?.(true);
  }, { signal });
  const bindSpin = (id: string, nudge: (direction: -1 | 1) => void): void => {
    const el = root.querySelector<HTMLElement>(id);
    if (!el) return;
    el.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown' && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const direction: -1 | 1 = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : -1;
      nudge(direction);
      queueAnnounce();
    }, { signal });
    el.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (activePointer !== null) return;
      const pointerId = event.pointerId;
      activePointer = pointerId;
      const startX = event.clientX;
      let applied = 0;
      let announced = false;
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const steps = Math.trunc((ev.clientX - startX) / 12);
        const delta = steps - applied;
        if (delta === 0) return;
        applied = steps;
        const direction: -1 | 1 = delta > 0 ? 1 : -1;
        for (let i = 0; i < Math.abs(delta); i++) nudge(direction);
      };
      const onLost = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        release(true);
      };
      const release = (announce: boolean) => {
        if (activePointer !== pointerId) return;
        activePointer = null;
        releaseDrag = null;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        el.removeEventListener('lostpointercapture', onLost);
        if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
        if (announce && !announced) {
          announced = true;
          queueAnnounce();
        }
      };
      const end = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        release(true);
      };
      releaseDrag = release;
      el.addEventListener('lostpointercapture', onLost, { signal });
      window.addEventListener('pointermove', move, { signal });
      window.addEventListener('pointerup', end, { signal });
      window.addEventListener('pointercancel', end, { signal });
      try {
        el.setPointerCapture(pointerId);
      } catch {
        // The pointer can already be gone. The window listeners still end the drag.
      }
    }, { signal });
  };
  bindSpin('#spinAperture', (direction) => {
    apply({ type: 'aperture', fstop: fstopFromT(Math.min(100, Math.max(0, tFromFstop(state.fstop) + direction * 4))) });
  });
  bindSpin('#spinFocal', (direction) => {
    apply({ type: 'focal', focal: state.focal + direction });
  });
  bindSpin('#spinFocus', (direction) => {
    const next = state.focus * (direction > 0 ? 1.04 : 1 / 1.04);
    apply({ type: 'focus', focus: next });
  });

  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * W;
    const y = ((event.clientY - rect.top) / rect.height) * H;
    const sensor = sensorOf(state.sensor);
    const id = hitScene(x, y, state.focal, sensor.w, sensor.h, W, H);
    if (!id) return;
    const layer = LAYERS.find((item) => item.id === id);
    if (!layer) return;
    apply({ type: 'focus', focus: layer.z });
    queueAnnounce();
  }, { signal });

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  motion.addEventListener('change', (event) => {
    reduce = event.matches;
    schedulePaint();
  }, { signal });

  paintPhoto = initPhoto(signal, (focus) => {
    apply({ type: 'focus', focus });
    queueAnnounce();
  }, (metres, viewW, viewH) => blurPxFor(metres, viewW, viewH));

  const shell = root.querySelector<HTMLElement>('#pofLive');
  if (shell) shell.hidden = false;
  const photoShell = document.querySelector<HTMLElement>('#pofPhotoLive');
  if (photoShell) photoShell.hidden = false;
  document.querySelector('#pofPhoto')?.setAttribute('aria-labelledby', 'photoHeading');
  layout();
  sync();
  updateReadouts(figures());
  schedulePaint();
}

const PHOTO_BANDS = 8;

function initPhoto(
  signal: AbortSignal,
  setFocus: (metres: number) => void,
  sceneBlur: (metres: number, viewW?: number, viewH?: number) => number,
): () => void {
  const canvas = document.querySelector<HTMLCanvasElement>('#photoFocus');
  if (!canvas) return () => {};
  const photoUrl = canvas.dataset.photo;
  const depthUrl = canvas.dataset.depth;
  if (!photoUrl || !depthUrl) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const photo = new Image();
  const depth = new Image();
  photo.decoding = 'async';
  depth.decoding = 'async';
  photo.src = photoUrl;
  depth.src = depthUrl;

  let layers: { canvas: HTMLCanvasElement; nearness: number }[] = [];
  let depthCanvas: HTMLCanvasElement | null = null;
  let ready = false;
  const cache = new Map<string, HTMLCanvasElement>();

  const build = (): void => {
    const long = Math.max(photo.naturalWidth, photo.naturalHeight);
    const scale = Math.min(1, 800 / long);
    const w = Math.max(2, Math.round(photo.naturalWidth * scale));
    const h = Math.max(2, Math.round(photo.naturalHeight * scale));
    const base = document.createElement('canvas');
    base.width = w;
    base.height = h;
    const bg = base.getContext('2d');
    if (!bg) return;
    bg.drawImage(photo, 0, 0, w, h);
    depthCanvas = document.createElement('canvas');
    depthCanvas.width = w;
    depthCanvas.height = h;
    const dg = depthCanvas.getContext('2d');
    if (!dg) return;
    dg.drawImage(depth, 0, 0, w, h);
    const pixels = dg.getImageData(0, 0, w, h).data;
    layers = [];
    for (let band = 0; band < PHOTO_BANDS; band++) {
      const mask = document.createElement('canvas');
      mask.width = w;
      mask.height = h;
      const mg = mask.getContext('2d');
      if (!mg) continue;
      const image = mg.createImageData(w, h);
      for (let p = 0; p < w * h; p++) {
        const near = pixels[p * 4] / 255;
        const index = Math.min(PHOTO_BANDS - 1, Math.floor(near * PHOTO_BANDS));
        image.data[p * 4 + 3] = index === band ? 255 : 0;
      }
      mg.putImageData(image, 0, 0);
      const layer = document.createElement('canvas');
      layer.width = w;
      layer.height = h;
      const lg = layer.getContext('2d');
      if (!lg) continue;
      lg.drawImage(base, 0, 0);
      lg.globalCompositeOperation = 'destination-in';
      lg.drawImage(mask, 0, 0);
      layers.push({ canvas: layer, nearness: (band + 0.5) / PHOTO_BANDS });
    }
    ready = true;
  };

  const blurred = (src: HTMLCanvasElement, index: number, radius: number): HTMLCanvasElement => {
    const bucket = radius < 0.5 ? 0 : Math.round(radius);
    const key = `${index}:${src.width}:${bucket}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const g = out.getContext('2d');
    if (!g) return src;
    g.imageSmoothingEnabled = true;
    if (bucket === 0) g.drawImage(src, 0, 0);
    else {
      const blurredLayer = gaussianBlur(src, bucket);
      g.drawImage(blurredLayer, 0, 0);
    }
    cache.set(key, out);
    if (cache.size > 48) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    return out;
  };

  const paint = (): void => {
    if (!ready || !depthCanvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.max(2, Math.round(rect.width * dpr));
    const bh = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, bw, bh);
    const ordered = [...layers].sort((a, b) => a.nearness - b.nearness);
    ordered.forEach((layer, index) => {
      const metres = metresFromRelativeDepth(layer.nearness);
      const radius = sceneBlur(metres, layer.canvas.width, layer.canvas.height);
      const sprite = blurred(layer.canvas, index, radius);
      ctx.drawImage(sprite, 0, 0, bw, bh);
    });
  };

  canvas.addEventListener('click', (event) => {
    if (!depthCanvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(depthCanvas.width - 1, Math.max(0, Math.round(((event.clientX - rect.left) / rect.width) * depthCanvas.width)));
    const y = Math.min(depthCanvas.height - 1, Math.max(0, Math.round(((event.clientY - rect.top) / rect.height) * depthCanvas.height)));
    const sample = depthCanvas.getContext('2d')?.getImageData(x, y, 1, 1).data;
    if (!sample) return;
    setFocus(metresFromRelativeDepth(sample[0] / 255));
  }, { signal });

  void Promise.all([photo.decode(), depth.decode()]).then(() => {
    if (signal.aborted) return;
    build();
    paint();
  }).catch(() => {});

  return paint;
}

document.addEventListener('astro:page-load', init);
