// The plane of focus study. Paints only when a control changes.
// Positions are CSS variables set with CSSOM setProperty (style-src is
// 'self'; style-src-attr allows the custom properties). No debug handle
// is attached to window. Listeners abort on the next page-load so a view
// transition cannot stack them.
import {
  type DofResult,
  type Sensor,
  type SensorId,
  SENSORS,
  cocAt,
  compute,
  distFromT,
  formatDistance,
  formatFstop,
  fstopFromT,
  isSensorId,
  tFromDist,
  tFromFstop,
} from '../utils/dof';

const YCAM = 0.92;
const BLUR_CAP = 56;
const BLUR_GAIN = 2;
const PAD = 80;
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

interface StudyState {
  focal: number;
  fstop: number;
  focus: number;
  sensor: SensorId;
}

let abort: AbortController | null = null;
let resizeObs: ResizeObserver | null = null;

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

  const root = document.querySelector<HTMLElement>('[data-pof]');
  if (!root) return;
  const canvas = root.querySelector<HTMLCanvasElement>('#scene');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  abort = new AbortController();
  const { signal } = abort;

  const W = canvas.width;
  const H = canvas.height;
  const blurOk = detectBlur(ctx);
  const filterNote = root.querySelector<HTMLElement>('#pof-filter-note');
  if (filterNote) filterNote.hidden = blurOk;

  let state: StudyState = { focal: 50, fstop: 2, focus: 4, sensor: 'full-frame' };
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
  };

  const blurPxFor = (distM: number): number => {
    const sensor = sensorOf(state.sensor);
    const coc = cocAt(distM * 1000, state.focus * 1000, state.focal, state.fstop);
    if (!Number.isFinite(coc)) return BLUR_CAP;
    const radius = ((coc * sensorScale(sensor)) / 2) * BLUR_GAIN;
    if (radius < 0.4) return 0;
    return Math.min(BLUR_CAP, radius);
  };

  const blit = (buf: HTMLCanvasElement, blur: number): void => {
    ctx.save();
    try {
      if (blurOk && blur >= 0.4) ctx.filter = `blur(${blur.toFixed(2)}px)`;
      else ctx.filter = 'none';
      ctx.drawImage(buf, -PAD, -PAD);
    } finally {
      ctx.filter = 'none';
      ctx.restore();
    }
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

  const updateReadouts = (result: DofResult): void => {
    must<HTMLElement>(root, '#outNear').textContent = formatDistance(result.near_mm);
    must<HTMLElement>(root, '#outFocus').textContent = formatDistance(result.focus_mm);
    must<HTMLElement>(root, '#outFar').textContent = formatDistance(result.far_mm);
    must<HTMLElement>(root, '#outTotal').textContent = formatDistance(result.total_mm);
    must<HTMLElement>(root, '#outHyper').textContent = formatDistance(result.hyperfocal_mm);
    placeBar(result);
    const setting = `Focus at ${formatDistance(result.focus_mm)}, sharp from ${formatDistance(result.near_mm)} to ${formatDistance(result.far_mm)}, on ${result.sensor_label} at ${Math.round(result.focal_mm)} millimetres, ${formatFstop(result.f_number)}.`;
    must<HTMLElement>(root, '#sceneSetting').textContent = setting;
    must<HTMLElement>(root, '#bar').setAttribute(
      'aria-label',
      `Acceptable sharpness from ${formatDistance(result.near_mm)} to ${formatDistance(result.far_mm)}. Hyperfocal ${formatDistance(result.hyperfocal_mm)}.`,
    );
  };

  const render = (): void => {
    const result = figures();
    try {
      if (dirtyGeom) rebuildGeom();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawSky(ctx);
      for (let i = FLOOR.length - 1; i >= 0; i--) {
        const z = FLOOR[i];
        const zMid = i === 0 ? z : (FLOOR[i - 1] + z) / 2;
        const buf = floorBuf[z];
        if (buf) blit(buf, blurPxFor(zMid));
      }
      for (const id of DRAW) {
        const layer = LAYERS.find((item) => item.id === id);
        const buf = buffers[id];
        if (layer && buf) blit(buf, blurPxFor(layer.z));
      }
      ctx.filter = 'none';
      drawFocusRibbon(ctx, state.focal, sensorOf(state.sensor), state.focus);
    } catch {
      // Numbers still move if the canvas blur path throws.
    }
    updateReadouts(result);
  };

  const paintLabels = (): void => {
    must<HTMLElement>(root, '#valAperture').textContent = formatFstop(state.fstop);
    must<HTMLElement>(root, '#valFocal').textContent = `${Math.round(state.focal)} mm`;
    must<HTMLElement>(root, '#valDistance').textContent = formatDistance(state.focus * 1000);
    aperture.setAttribute('aria-valuetext', formatFstop(state.fstop));
    focal.setAttribute('aria-valuetext', `${Math.round(state.focal)} millimetres`);
    distance.setAttribute('aria-valuetext', formatDistance(state.focus * 1000));
  };

  const sync = (): void => {
    aperture.value = String(tFromFstop(state.fstop));
    focal.value = String(Math.round(state.focal));
    distance.value = String(tFromDist(state.focus));
    root.querySelectorAll<HTMLInputElement>('input[name="sensor"]').forEach((el) => {
      el.checked = el.value === state.sensor;
    });
    paintLabels();
  };

  const readForm = (): void => {
    state.fstop = fstopFromT(parseFloat(aperture.value));
    const nextFocal = parseFloat(focal.value);
    if (nextFocal !== state.focal) dirtyGeom = true;
    state.focal = nextFocal;
    state.focus = distFromT(parseFloat(distance.value));
    const selected = root.querySelector<HTMLInputElement>('input[name="sensor"]:checked');
    const next = selected?.value ?? state.sensor;
    if (isSensorId(next) && next !== state.sensor) {
      state.sensor = next;
      dirtyGeom = true;
    }
    paintLabels();
  };

  const announce = (): void => {
    const result = figures();
    const msg = `${formatFstop(result.f_number)}, ${Math.round(result.focal_mm)} millimetres, focus ${formatDistance(result.focus_mm)}, ${result.sensor_label}. Near ${formatDistance(result.near_mm)}, far ${formatDistance(result.far_mm)}.`;
    if (msg === lastAnnounce) return;
    lastAnnounce = msg;
    live.textContent = msg;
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
      state.focus = layer.z;
      sync();
      render();
      announce();
    }, { signal });
    chips.append(btn);
    buttons.push(btn);
  }

  const layout = (): void => layoutChips(buttons);
  layout();
  resizeObs = new ResizeObserver(() => layout());
  resizeObs.observe(chips);
  void document.fonts.ready.then(() => {
    if (signal.aborted) return;
    layout();
  });

  aperture.addEventListener('input', () => {
    readForm();
    render();
  }, { signal });
  focal.addEventListener('input', () => {
    dirtyGeom = true;
    readForm();
    render();
  }, { signal });
  distance.addEventListener('input', () => {
    readForm();
    render();
  }, { signal });
  form.addEventListener('change', () => {
    readForm();
    render();
    announce();
  }, { signal });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
  }, { signal });
  reset.addEventListener('click', () => {
    state = { focal: 50, fstop: 2, focus: 4, sensor: 'full-frame' };
    dirtyGeom = true;
    sync();
    render();
    announce();
  }, { signal });

  canvas.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const zs = LAYERS.map((layer) => layer.z).sort((a, b) => a - b);
    let best = 0;
    let dmin = 1e9;
    for (let i = 0; i < zs.length; i++) {
      const d = Math.abs(zs[i] - state.focus);
      if (d < dmin) {
        dmin = d;
        best = i;
      }
    }
    if (event.key === 'ArrowLeft' && best > 0) state.focus = zs[best - 1];
    if (event.key === 'ArrowRight' && best < zs.length - 1) state.focus = zs[best + 1];
    sync();
    render();
    announce();
  }, { signal });

  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * W;
    const y = ((event.clientY - rect.top) / rect.height) * H;
    const f = state.focal;
    const sensor = sensorOf(state.sensor);
    let best: Layer | null = null;
    let bestD = 1e9;
    for (const layer of LAYERS) {
      const gnd = project(0, 0, layer.z, f, sensor);
      const midY = layer.id === 'hills' ? 6 : layer.id === 'trees' ? 8 : 1.2;
      const mid = project(0, midY, layer.z, f, sensor);
      const anchor = layer.id === 'chair'
        ? project(0.55, 0.5, layer.z, f, sensor)
        : layer.id === 'glass'
          ? project(-0.28, 0.95, layer.z, f, sensor)
          : gnd;
      const d = Math.abs(y - gnd[1]) * 0.35 + Math.abs(y - mid[1]) * 0.2 + Math.abs(x - anchor[0]) * 0.6;
      if (d < bestD) {
        bestD = d;
        best = layer;
      }
    }
    if (!best) return;
    state.focus = best.z;
    sync();
    render();
    announce();
  }, { signal });

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  motion.addEventListener('change', (event) => {
    reduce = event.matches;
    render();
  }, { signal });

  sync();
  render();
}

document.addEventListener('astro:page-load', init);
