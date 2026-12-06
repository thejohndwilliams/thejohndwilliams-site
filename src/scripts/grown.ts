// Grown: a neural cellular automaton for the JW monogram.
// Weights stay float32. The grown snapshot inside the bundle is float16.
// Listeners ride one AbortController so astro:page-load cannot stack them.
// Asset URLs are absolute so they resolve on /grown and /grown/.

const GROW_IDLE = 400;
const HEAL_BUDGET = 180;
const MIN_ALIVE = 24;
const FIRE = 0.5;
const BRUSH = 4.5;
const PATCH = 6;

type ModelKey = 'repair' | 'plain';
type StepName = 'seed' | 'grow' | 'inside' | 'damage';

interface Bundle {
  C: number;
  HID: number;
  H: number;
  W: number;
  SNAP: number;
  w1: Float32Array;
  b1: Float32Array;
  w2: Float32Array;
  snapshot: Float32Array;
}

interface Flash {
  x: number;
  y: number;
  r: number;
  t: number;
}

interface Ring {
  on: boolean;
  x: number;
  y: number;
  r: number;
}

interface NcaHandle {
  readonly X: Float32Array;
  readonly N: number;
  readonly C: number;
  readonly H: number;
  readonly W: number;
  readonly steps: number;
  readonly running: boolean;
  readonly ready: boolean;
  readonly reduce: boolean;
  readonly model: ModelKey;
  readonly insideOn: boolean;
  readonly ring: Ring;
  step: (f?: number) => void;
  seed: () => void;
  loadSnapshot: () => boolean;
  eraseAt: (cx: number, cy: number, r: number) => boolean;
  erasePatch: () => void;
  regrow: () => void;
  draw: () => void;
  switchModel: (key: ModelKey) => Promise<void>;
  setRunning: (v: boolean, msg?: string) => void;
  canErase: () => boolean;
  aliveCount: () => number;
  stepMs: () => number[];
}

interface LenisLike {
  stop?: () => void;
  start?: () => void;
}

const BUNDLES: Record<ModelKey, string> = {
  repair: '/grown/nca_bundle.bin',
  plain: '/grown/nca_bundle_nodamage.bin',
};

const models: Partial<Record<ModelKey, Bundle>> = {};
const inflight: Partial<Record<ModelKey, Promise<Bundle>>> = {};

let session: AbortController | null = null;

function must<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`grown: missing ${selector}`);
  return el;
}

function isStepName(value: string): value is StepName {
  return value === 'seed' || value === 'grow' || value === 'inside' || value === 'damage';
}

function isModelKey(value: string | undefined): value is ModelKey {
  return value === 'repair' || value === 'plain';
}

function lenis(): LenisLike | undefined {
  return (window as Window & { __lenis?: LenisLike }).__lenis;
}

function f16ToF32(u: number): number {
  const s = (u & 0x8000) >> 15;
  const e = (u & 0x7c00) >> 10;
  const f = u & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? NaN : (s ? -Infinity : Infinity);
  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

function parseBundle(buf: ArrayBuffer): Bundle {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'NCA2') throw new Error('Unexpected bundle format');
  const bundle: Bundle = {
    C: dv.getUint16(4, true),
    HID: dv.getUint16(6, true),
    H: dv.getUint16(8, true),
    W: dv.getUint16(10, true),
    SNAP: dv.getUint16(12, true),
    w1: new Float32Array(0),
    b1: new Float32Array(0),
    w2: new Float32Array(0),
    snapshot: new Float32Array(0),
  };
  const n = bundle.H * bundle.W;
  let o = 16;
  const rd = (len: number): Float32Array => {
    const a = new Float32Array(len);
    for (let i = 0; i < len; i++) a[i] = dv.getFloat32(o + i * 4, true);
    o += len * 4;
    return a;
  };
  bundle.w1 = rd(bundle.HID * 3 * bundle.C);
  bundle.b1 = rd(bundle.HID);
  bundle.w2 = rd(bundle.C * bundle.HID);
  bundle.snapshot = new Float32Array(bundle.C * n);
  for (let i = 0; i < bundle.C * n; i++) bundle.snapshot[i] = f16ToF32(dv.getUint16(o + i * 2, true));
  return bundle;
}

async function fetchModel(key: ModelKey): Promise<Bundle> {
  const cached = models[key];
  if (cached) return cached;
  const pending = inflight[key];
  if (pending) return pending;
  const job = (async () => {
    const res = await fetch(BUNDLES[key]);
    if (!res.ok) throw new Error('Could not load ' + BUNDLES[key]);
    const parsed = parseBundle(await res.arrayBuffer());
    models[key] = parsed;
    return parsed;
  })();
  inflight[key] = job;
  try {
    return await job;
  } catch (err) {
    delete inflight[key];
    throw err;
  }
}

function context2d(canvas: HTMLCanvasElement, alpha: boolean): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { alpha });
  if (!ctx) throw new Error('grown: no canvas context');
  return ctx;
}

async function boot(root: HTMLElement, signal: AbortSignal): Promise<void> {
  const cv = must<HTMLCanvasElement>(root, '#c');
  const stillEl = must<HTMLImageElement>(root, '#still');
  const st = must<HTMLElement>(root, '#st');
  const live = must<HTMLElement>(root, '#live');
  const pp = must<HTMLButtonElement>(root, '#pp');
  const againEl = must<HTMLElement>(root, '#again');
  const failEl = must<HTMLElement>(root, '#fail');
  const insideBtn = must<HTMLButtonElement>(root, '#inside-btn');
  const insideEl = must<HTMLElement>(root, '#inside');
  const chan = must<HTMLCanvasElement>(root, '#chan');
  const switchEl = must<HTMLElement>(root, '#switch');
  const msLive = must<HTMLElement>(root, '#ms-live');
  const controls = must<HTMLElement>(root, '#controls');
  const howto = must<HTMLElement>(root, '#nca-howto');
  const ctx = context2d(cv, false);
  const cctx = context2d(chan, false);

  let C = 0;
  let HID = 0;
  let H = 0;
  let W = 0;
  let N = 0;
  let SNAP_STEPS = 0;
  let w1 = new Float32Array(0);
  let b1 = new Float32Array(0);
  let w2 = new Float32Array(0);
  let snapshot: Float32Array | null = null;
  let X: Float32Array | null = null;
  let Y = new Float32Array(0);
  let P = new Float32Array(0);
  let A = new Uint8Array(0);
  let A2 = new Uint8Array(0);
  let NZ = new Uint8Array(0);
  let NB = new Uint8Array(0);
  let DSC = new Float32Array(0);
  let HIDV = new Float32Array(0);
  let pix: ImageData | null = null;
  let off: HTMLCanvasElement | null = null;
  let offCtx: CanvasRenderingContext2D | null = null;
  let cpix: ImageData | null = null;
  let coff: HTMLCanvasElement | null = null;
  let coffCtx: CanvasRenderingContext2D | null = null;
  let modelKey: ModelKey = 'repair';
  let steps = 0;
  let running = false;
  let raf = 0;
  let visible = true;
  let reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cursorX = 0;
  let cursorY = 0;
  let ringOn = false;
  let flash: Flash | null = null;
  let ready = false;
  let growCap = GROW_IDLE;
  let insideOn = false;
  const stepMsSamples: number[] = [];
  let lenisHeld = false;

  const state = (): Float32Array => {
    if (!X) throw new Error('grown: model is not ready');
    return X;
  };

  function releaseLenis(): void {
    if (!lenisHeld) return;
    lenisHeld = false;
    lenis()?.start?.();
  }

  function holdLenis(): void {
    if (lenisHeld) return;
    lenis()?.stop?.();
    lenisHeld = true;
  }

  function stopLoop(): void {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    releaseLenis();
  }

  signal.addEventListener('abort', stopLoop);

  function announce(msg?: string): void {
    if (msg) live.textContent = msg;
  }

  function setRunning(v: boolean, msg?: string): void {
    running = v;
    pp.textContent = v ? 'Pause' : 'Play';
    pp.setAttribute('aria-pressed', v ? 'true' : 'false');
    announce(msg);
    if (!v && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (v && !raf && !signal.aborted) raf = requestAnimationFrame(loop);
  }

  function hideStill(): void {
    stillEl.classList.add('is-hidden');
  }

  function showStillImg(): void {
    stillEl.classList.remove('is-hidden');
  }

  function showAgain(v: boolean): void {
    againEl.hidden = !v;
  }

  function seed(): void {
    const grid = state();
    grid.fill(0);
    const i = (H >> 1) * W + (W >> 1);
    for (let c = 0; c < C; c++) grid[c * N + i] = 1;
    steps = 0;
    growCap = GROW_IDLE;
    cursorX = W >> 1;
    cursorY = H >> 1;
    showAgain(false);
  }

  function loadSnapshot(): boolean {
    const grid = state();
    if (!snapshot) return false;
    grid.set(snapshot);
    steps = SNAP_STEPS;
    growCap = SNAP_STEPS;
    showAgain(false);
    return true;
  }

  function aliveCount(): number {
    const grid = state();
    let n = 0;
    for (let i = 0; i < N; i++) if (grid[i] > 0.1) n++;
    return n;
  }

  function markAlive(src: Float32Array, out: Uint8Array): void {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let m = 0;
        for (let dy = -1; dy <= 1 && !m; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= W) continue;
            if (src[yy * W + xx] > 0.1) {
              m = 1;
              break;
            }
          }
        }
        out[y * W + x] = m;
      }
    }
  }

  function markAny(src: Uint8Array, out: Uint8Array): void {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let m = 0;
        for (let dy = -1; dy <= 1 && !m; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx >= 0 && xx < W && src[yy * W + xx]) {
              m = 1;
              break;
            }
          }
        }
        out[y * W + x] = m;
      }
    }
  }

  function step(f?: number): void {
    const rate = f === undefined ? FIRE : f;
    const grid = state();
    const t0 = performance.now();
    markAlive(grid.subarray(0, N), A);
    // Cells whose whole 3x3 neighborhood is exactly zero perceive zeros, so
    // their update is the constant DSC (relu(b1) through w2). Same arithmetic,
    // far less work on the empty background.
    NZ.fill(0);
    for (let c = 0; c < C; c++) {
      const o = c * N;
      for (let i = 0; i < N; i++) if (grid[o + i] !== 0) NZ[i] = 1;
    }
    markAny(NZ, NB);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const go = rate >= 1 || Math.random() < rate;
        if (!go) {
          for (let c2 = 0; c2 < C; c2++) Y[c2 * N + i] = grid[c2 * N + i];
          continue;
        }
        if (!NB[i]) {
          for (let c2 = 0; c2 < C; c2++) Y[c2 * N + i] = grid[c2 * N + i] + DSC[c2];
          continue;
        }
        for (let c = 0; c < C; c++) {
          const o = c * N;
          const v = grid[o + i];
          const l = x > 0 ? grid[o + i - 1] : 0;
          const r = x < W - 1 ? grid[o + i + 1] : 0;
          const u = y > 0 ? grid[o + i - W] : 0;
          const d = y < H - 1 ? grid[o + i + W] : 0;
          const ul = x > 0 && y > 0 ? grid[o + i - W - 1] : 0;
          const ur = x < W - 1 && y > 0 ? grid[o + i - W + 1] : 0;
          const dl = x > 0 && y < H - 1 ? grid[o + i + W - 1] : 0;
          const dr = x < W - 1 && y < H - 1 ? grid[o + i + W + 1] : 0;
          P[c * 3] = v;
          P[c * 3 + 1] = ((ur + 2 * r + dr) - (ul + 2 * l + dl)) / 8;
          P[c * 3 + 2] = ((dl + 2 * d + dr) - (ul + 2 * u + ur)) / 8;
        }
        for (let h = 0; h < HID; h++) {
          let s = b1[h];
          const b = h * 3 * C;
          for (let k = 0; k < 3 * C; k++) s += w1[b + k] * P[k];
          HIDV[h] = s > 0 ? s : 0;
        }
        for (let c2 = 0; c2 < C; c2++) {
          let t = 0;
          const b2 = c2 * HID;
          for (let h3 = 0; h3 < HID; h3++) t += w2[b2 + h3] * HIDV[h3];
          Y[c2 * N + i] = grid[c2 * N + i] + t;
        }
      }
    }
    markAlive(Y.subarray(0, N), A2);
    for (let j = 0; j < N; j++) {
      const keep = A[j] & A2[j] ? 1 : 0;
      for (let c3 = 0; c3 < C; c3++) grid[c3 * N + j] = Y[c3 * N + j] * keep;
    }
    steps++;
    stepMsSamples.push(performance.now() - t0);
    if (stepMsSamples.length > 120) stepMsSamples.shift();
  }

  function drawRing(cx: number, cy: number, r: number, alpha: number): void {
    const sx = cv.width / W;
    const sy = cv.height / H;
    ctx.save();
    ctx.strokeStyle = 'rgba(244,234,222,' + alpha + ')';
    ctx.lineWidth = Math.max(1.5, cv.width / 448);
    ctx.beginPath();
    ctx.ellipse((cx + 0.5) * sx, (cy + 0.5) * sy, r * sx, r * sy, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawChannels(): void {
    if (!coff || !coffCtx || !X) return;
    const cols = 5;
    const gap = 2;
    const tw = W;
    const th = H;
    const cw = cols * tw + (cols - 1) * gap;
    const rows = Math.ceil((C - 1) / cols);
    const ch = rows * th + (rows - 1) * gap;
    if (coff.width !== cw || coff.height !== ch) {
      coff.width = cw;
      coff.height = ch;
      cpix = new ImageData(cw, ch);
    }
    if (!cpix) return;
    const d = cpix.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 10;
      d[i + 1] = 10;
      d[i + 2] = 10;
      d[i + 3] = 255;
    }
    for (let c = 1; c < C; c++) {
      const o = c * N;
      let m = 1e-6;
      for (let i = 0; i < N; i++) {
        const v = Math.abs(X[o + i]);
        if (v > m) m = v;
      }
      const k = c - 1;
      const ox = (k % cols) * (tw + gap);
      const oy = Math.floor(k / cols) * (th + gap);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const v = X[o + y * W + x] / m;
          const p = ((oy + y) * cw + ox + x) * 4;
          if (v >= 0) {
            d[p] = 10 + 234 * v;
            d[p + 1] = 10 + 224 * v;
            d[p + 2] = 10 + 212 * v;
          } else {
            // False color for a negative hidden value. Not navy-hour.
            const a = -v;
            d[p] = 10 + 117 * a;
            d[p + 1] = 10 + 137 * a;
            d[p + 2] = 10 + 153 * a;
          }
        }
      }
    }
    coffCtx.putImageData(cpix, 0, 0);
    const scale = Math.floor(chan.width / cw) || 1;
    const hh = ch * scale;
    if (chan.height !== hh) chan.height = hh;
    cctx.imageSmoothingEnabled = false;
    cctx.fillStyle = '#0a0a0a';
    cctx.fillRect(0, 0, chan.width, chan.height);
    const dx = Math.floor((chan.width - cw * scale) / 2);
    cctx.drawImage(coff, dx, 0, cw * scale, ch * scale);
  }

  function draw(): void {
    if (!pix || !off || !offCtx || !X) return;
    const d = pix.data;
    for (let i = 0; i < N; i++) {
      let a = X[i];
      a = a < 0 ? 0 : a > 1 ? 1 : a;
      d[i * 4] = 10 + 234 * a;
      d[i * 4 + 1] = 10 + 224 * a;
      d[i * 4 + 2] = 10 + 212 * a;
      d[i * 4 + 3] = 255;
    }
    offCtx.putImageData(pix, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, cv.width, cv.height);
    if (ringOn) drawRing(cursorX, cursorY, BRUSH, 0.75);
    if (flash) {
      const age = steps - flash.t;
      if (age >= 0 && age < 24) drawRing(flash.x, flash.y, flash.r, 0.6 * (1 - age / 24));
      else flash = null;
    }
    st.textContent = 'step ' + steps;
    if (insideOn) drawChannels();
  }

  function canErase(): boolean {
    return ready && aliveCount() >= MIN_ALIVE;
  }

  function afterDamage(): boolean {
    if (aliveCount() < MIN_ALIVE) {
      setRunning(false, 'Nothing is left to repair. Press Grow again.');
      showAgain(true);
      return true;
    }
    return false;
  }

  function eraseAt(cx: number, cy: number, r: number): boolean {
    if (!canErase()) {
      announce('Still growing.');
      return false;
    }
    const grid = state();
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r * r) {
          for (let c = 0; c < C; c++) grid[c * N + y * W + x] = 0;
        }
      }
    }
    growCap = steps + HEAL_BUDGET;
    hideStill();
    draw();
    if (afterDamage()) return true;
    if (!running) setRunning(true, 'Erased a patch. It is regrowing.');
    else announce('Erased a patch. It is regrowing.');
    return true;
  }

  function erasePatch(): void {
    if (!ready) return;
    if (aliveCount() < MIN_ALIVE && steps >= growCap) {
      afterDamage();
      return;
    }
    const grid = state();
    const cells: Array<[number, number]> = [];
    for (let y = 6; y < H - 6; y++) {
      for (let x = 6; x < W - 6; x++) if (grid[y * W + x] > 0.5) cells.push([x, y]);
    }
    let cx: number;
    let cy: number;
    if (cells.length) {
      const c = cells[Math.floor(Math.random() * cells.length)];
      cx = c[0];
      cy = c[1];
    } else {
      cx = W >> 1;
      cy = H >> 1;
    }
    flash = { x: cx, y: cy, r: PATCH, t: steps };
    eraseAt(cx, cy, PATCH);
  }

  function cellFromEvent(e: PointerEvent): [number, number] {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W - 0.5, ((e.clientY - r.top) / r.height) * H - 0.5];
  }

  function updateMsLive(): void {
    if (stepMsSamples.length < 10) return;
    const s = stepMsSamples.slice().sort((a, b) => a - b);
    const med = s[s.length >> 1];
    msLive.textContent = med.toFixed(1) + ' ms (median of the last ' + s.length + ' steps)';
  }

  function loop(): void {
    raf = 0;
    if (signal.aborted || !running || !visible || document.hidden) return;
    step();
    draw();
    hideStill();
    if (steps % 30 === 0) {
      updateMsLive();
      if (aliveCount() === 0) {
        setRunning(false);
        showAgain(true);
        announce('Nothing is left to repair. Press Grow again.');
        return;
      }
    }
    if (steps >= growCap) {
      setRunning(false, reduce ? 'Growth finished.' : 'Holding the grown monogram.');
      updateMsLive();
      return;
    }
    if (signal.aborted) return;
    raf = requestAnimationFrame(loop);
  }

  function regrow(): void {
    if (!ready) return;
    seed();
    hideStill();
    draw();
    growCap = GROW_IDLE;
    setRunning(true, 'Growing from a single cell.');
  }

  function useModel(m: Bundle): void {
    const first = X === null;
    if (!first && (m.C !== C || m.H !== H || m.W !== W || m.HID !== HID)) throw new Error('Model shape mismatch');
    C = m.C;
    HID = m.HID;
    H = m.H;
    W = m.W;
    SNAP_STEPS = m.SNAP;
    N = H * W;
    w1 = m.w1;
    b1 = m.b1;
    w2 = m.w2;
    snapshot = m.snapshot;
    DSC = new Float32Array(C);
    for (let c = 0; c < C; c++) {
      let t = 0;
      for (let h = 0; h < HID; h++) t += w2[c * HID + h] * (b1[h] > 0 ? b1[h] : 0);
      DSC[c] = t;
    }
    if (first) {
      X = new Float32Array(C * N);
      Y = new Float32Array(C * N);
      P = new Float32Array(3 * C);
      A = new Uint8Array(N);
      A2 = new Uint8Array(N);
      NZ = new Uint8Array(N);
      NB = new Uint8Array(N);
      HIDV = new Float32Array(HID);
      pix = new ImageData(W, H);
      off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      offCtx = context2d(off, true);
      coff = document.createElement('canvas');
      coffCtx = context2d(coff, true);
      cursorX = W >> 1;
      cursorY = H >> 1;
    }
  }

  async function switchModel(key: ModelKey): Promise<void> {
    if (!ready || key === modelKey || signal.aborted) return;
    const btns = switchEl.querySelectorAll<HTMLButtonElement>('.seg');
    btns.forEach((b) => {
      b.disabled = true;
    });
    try {
      const m = await fetchModel(key);
      if (signal.aborted) return;
      useModel(m);
      modelKey = key;
      btns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.model === key ? 'true' : 'false'));
      loadSnapshot();
      hideStill();
      draw();
      setRunning(false, key === 'plain'
        ? 'Now running the twin trained without damage. Erase part of it to compare.'
        : 'Now running the rule trained with damage. Erase part of it to compare.');
    } catch (err) {
      if (!signal.aborted) {
        announce('That version did not load.');
        console.error(err);
      }
    } finally {
      if (!signal.aborted) {
        btns.forEach((b) => {
          b.disabled = false;
        });
      }
    }
  }

  function setInside(v: boolean): void {
    insideOn = v;
    insideEl.hidden = !v;
    insideBtn.setAttribute('aria-pressed', v ? 'true' : 'false');
    if (v && ready) drawChannels();
    announce(v ? 'Showing the hidden channels.' : 'Hid the hidden channels.');
  }

  function focusPiece(): void {
    const piece = root.querySelector('#piece');
    piece?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }

  function runStep(which: StepName, li: HTMLElement | null): void {
    if (!ready) return;
    root.querySelectorAll<HTMLElement>('.step').forEach((s) => s.classList.toggle('is-current', s === li));
    focusPiece();
    switch (which) {
      case 'seed':
        seed();
        hideStill();
        draw();
        setRunning(false, 'One live cell in an empty grid. Press Play to let it grow.');
        break;
      case 'grow':
        regrow();
        break;
      case 'inside':
        if (!insideOn) setInside(true);
        if (steps < 60) regrow();
        break;
      case 'damage':
        if (aliveCount() < MIN_ALIVE || steps < 120) loadSnapshot();
        erasePatch();
        break;
      default: {
        const unexpected: never = which;
        throw new Error(`Unknown step ${String(unexpected)}`);
      }
    }
  }

  function setControlsEnabled(v: boolean): void {
    root.querySelectorAll<HTMLButtonElement>('#controls button, .step-btn').forEach((b) => {
      b.disabled = !v;
    });
  }

  function fail(err: unknown): void {
    ready = false;
    running = false;
    st.textContent = 'load failed';
    showStillImg();
    failEl.hidden = false;
    setControlsEnabled(false);
    cv.setAttribute('aria-label', 'The finished J W monogram. The live model did not load.');
    announce('The live model did not load. The finished monogram is shown.');
    console.error(err);
  }

  function bind(): void {
    const listen = <E extends Event>(target: EventTarget, type: string, fn: (ev: E) => void): void => {
      target.addEventListener(type, (ev) => fn(ev as E), { signal });
    };

    must<HTMLButtonElement>(root, '#regrow').addEventListener('click', regrow, { signal });
    must<HTMLButtonElement>(root, '#again-btn').addEventListener('click', regrow, { signal });
    must<HTMLButtonElement>(root, '#erase').addEventListener('click', erasePatch, { signal });
    insideBtn.addEventListener('click', () => setInside(!insideOn), { signal });
    pp.addEventListener('click', () => {
      if (!ready) return;
      if (running) setRunning(false);
      else {
        if (steps >= growCap) growCap = steps + HEAL_BUDGET;
        hideStill();
        setRunning(true);
      }
    }, { signal });
    switchEl.querySelectorAll<HTMLButtonElement>('.seg').forEach((b) => {
      b.addEventListener('click', () => {
        if (isModelKey(b.dataset.model)) void switchModel(b.dataset.model);
      }, { signal });
    });
    root.querySelectorAll<HTMLButtonElement>('.step-btn').forEach((b) => {
      b.hidden = false;
      b.addEventListener('click', () => {
        const which = b.dataset.step ?? '';
        const li = b.closest('.step');
        if (isStepName(which)) runStep(which, li instanceof HTMLElement ? li : null);
      }, { signal });
    });

    let down = false;
    listen<PointerEvent>(cv, 'pointerdown', (e) => {
      if (!ready) return;
      down = true;
      holdLenis();
      try { cv.setPointerCapture(e.pointerId); } catch { /* already released */ }
      const p = cellFromEvent(e);
      cursorX = p[0];
      cursorY = p[1];
      ringOn = true;
      eraseAt(p[0], p[1], BRUSH);
      e.preventDefault();
    });
    listen<PointerEvent>(cv, 'pointermove', (e) => {
      if (!ready) return;
      const p = cellFromEvent(e);
      cursorX = p[0];
      cursorY = p[1];
      ringOn = e.pointerType !== 'touch' || down;
      if (down) eraseAt(p[0], p[1], BRUSH);
      else if (!running) draw();
    });
    listen<PointerEvent>(cv, 'pointerleave', () => {
      if (!down) {
        ringOn = false;
        if (ready && !running) draw();
      }
    });
    const up = (e: PointerEvent): void => {
      down = false;
      releaseLenis();
      if (e.pointerType === 'touch') ringOn = false;
      try { cv.releasePointerCapture(e.pointerId); } catch { /* not captured */ }
      if (ready && !running) draw();
    };
    listen<PointerEvent>(cv, 'pointerup', up);
    listen<PointerEvent>(cv, 'pointercancel', up);

    cv.addEventListener('focus', () => {
      ringOn = true;
      cursorX = Math.round(cursorX);
      cursorY = Math.round(cursorY);
      if (ready) draw();
    }, { signal });
    cv.addEventListener('blur', () => {
      ringOn = false;
      if (ready) draw();
    }, { signal });
    cv.addEventListener('keydown', (e) => {
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
        e.preventDefault();
        ringOn = true;
        cursorX = Math.round(cursorX);
        cursorY = Math.round(cursorY);
        if (k === 'ArrowLeft') cursorX = Math.max(0, cursorX - 1);
        if (k === 'ArrowRight') cursorX = Math.min(W - 1, cursorX + 1);
        if (k === 'ArrowUp') cursorY = Math.max(0, cursorY - 1);
        if (k === 'ArrowDown') cursorY = Math.min(H - 1, cursorY + 1);
        if (ready) draw();
      } else if (k === ' ' || k === 'Enter') {
        e.preventDefault();
        ringOn = true;
        eraseAt(cursorX, cursorY, BRUSH);
      } else if (k === 'r' || k === 'R') {
        e.preventDefault();
        regrow();
      } else if (k === 'p' || k === 'P') {
        e.preventDefault();
        pp.click();
      }
    }, { signal });

    document.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t instanceof Element && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t === cv)) return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        regrow();
      }
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        pp.click();
      }
    }, { signal });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && running && !raf && !signal.aborted) raf = requestAnimationFrame(loop);
    }, { signal });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible && running && !raf && !signal.aborted) raf = requestAnimationFrame(loop);
      });
      io.observe(cv);
      signal.addEventListener('abort', () => io.disconnect());
    }

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener('change', (e) => {
      reduce = e.matches;
    }, { signal });
  }

  controls.hidden = false;
  howto.hidden = false;
  bind();
  setControlsEnabled(false);
  st.textContent = 'loading';

  try {
    const m = await fetchModel('repair');
    if (signal.aborted) return;
    useModel(m);
    ready = true;
    setControlsEnabled(true);
    if (switchEl.dataset.twin === '1') switchEl.hidden = false;
    const handle: NcaHandle = {
      get X() { return state(); },
      get N() { return N; },
      get C() { return C; },
      get H() { return H; },
      get W() { return W; },
      get steps() { return steps; },
      get running() { return running; },
      get ready() { return ready; },
      get reduce() { return reduce; },
      get model() { return modelKey; },
      get insideOn() { return insideOn; },
      get ring() { return { on: ringOn, x: cursorX, y: cursorY, r: BRUSH }; },
      step,
      seed,
      loadSnapshot,
      eraseAt,
      erasePatch,
      regrow,
      draw,
      switchModel,
      setRunning,
      canErase,
      aliveCount,
      stepMs: () => stepMsSamples.slice(),
    };
    (window as Window & { __nca?: NcaHandle }).__nca = handle;
    if (reduce) {
      loadSnapshot();
      draw();
      hideStill();
      setRunning(false, 'Motion is reduced. Showing the finished monogram. Press Regrow to watch it grow, or erase a patch to watch it repair.');
    } else {
      seed();
      hideStill();
      draw();
      setRunning(true, 'Growing from a single cell.');
    }
  } catch (err) {
    if (!signal.aborted) fail(err);
  }
}

function init(): void {
  session?.abort();
  const root = document.getElementById('grown');
  if (!(root instanceof HTMLElement)) {
    delete (window as Window & { __nca?: NcaHandle }).__nca;
    return;
  }
  session = new AbortController();
  void boot(root, session.signal);
}

document.addEventListener('astro:page-load', init);
