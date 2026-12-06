/**
 * Screen hit tests for the staged scene. The front-most drawn body under
 * the point wins. Padding is applied only after that search misses, so a
 * nearer shape's margin cannot shave a farther body down to a sliver.
 */

export const SCENE_YCAM = 0.92;

export const SCENE_LAYER_IDS = ['glass', 'chair', 'figure', 'arch', 'colonnade', 'trees', 'hills'] as const;

export interface HitBody {
  id: string;
  z: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const pillar = (x: number): HitBody => ({
  id: 'colonnade',
  z: 10,
  x0: x - 0.24,
  x1: x + 0.24,
  y0: 0.2,
  y1: 3.45,
});

const tree = (x: number): HitBody => ({
  id: 'trees',
  z: 18,
  x0: x - 0.85,
  x1: x + 0.85,
  y0: 0.2,
  y1: 4.2,
});

export const SCENE_BODIES: readonly HitBody[] = [
  { id: 'glass', z: 1.5, x0: -0.42, x1: -0.14, y0: 0.8, y1: 1.12 },
  { id: 'chair', z: 2.2, x0: 0.32, x1: 0.82, y0: 0, y1: 1.0 },
  { id: 'figure', z: 4, x0: -0.32, x1: 0.34, y0: 0, y1: 1.75 },
  { id: 'arch', z: 7, x0: -1.58, x1: -1.12, y0: 0, y1: 2.35 },
  { id: 'arch', z: 7, x0: 1.12, x1: 1.58, y0: 0, y1: 2.35 },
  { id: 'arch', z: 7, x0: -1.2, x1: 1.2, y0: 2.4, y1: 3.55 },
  pillar(-7.5),
  pillar(-4.5),
  pillar(-1.5),
  pillar(1.5),
  pillar(4.5),
  pillar(7.5),
  tree(-11),
  tree(-7),
  tree(-3.5),
  tree(1.2),
  tree(5.5),
  tree(9),
  tree(13),
  { id: 'hills', z: 50, x0: -40, x1: 40, y0: 0.3, y1: 9 },
];

export function projectScene(
  x: number,
  y: number,
  z: number,
  focalMm: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
): [number, number] {
  const scale = Math.max(viewW / sensorW, viewH / sensorH);
  return [
    viewW / 2 + ((focalMm * x) / z) * scale,
    viewH / 2 - ((focalMm * (y - SCENE_YCAM)) / z) * scale,
  ];
}

function bodyRect(
  body: HitBody,
  focalMm: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
  pad: number,
): { x0: number; y0: number; x1: number; y1: number } | null {
  const corners = [
    projectScene(body.x0, body.y0, body.z, focalMm, sensorW, sensorH, viewW, viewH),
    projectScene(body.x1, body.y0, body.z, focalMm, sensorW, sensorH, viewW, viewH),
    projectScene(body.x0, body.y1, body.z, focalMm, sensorW, sensorH, viewW, viewH),
    projectScene(body.x1, body.y1, body.z, focalMm, sensorW, sensorH, viewW, viewH),
  ];
  let x0 = Math.min(...corners.map((p) => p[0])) - pad;
  let x1 = Math.max(...corners.map((p) => p[0])) + pad;
  let y0 = Math.min(...corners.map((p) => p[1])) - pad;
  let y1 = Math.max(...corners.map((p) => p[1])) + pad;
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(viewW, x1);
  y1 = Math.min(viewH, y1);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x0, y0, x1, y1 };
}

function frontMost(
  px: number,
  py: number,
  focalMm: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
  pad: number,
): string | null {
  let bestId: string | null = null;
  let bestZ = Number.POSITIVE_INFINITY;
  for (const body of SCENE_BODIES) {
    const rect = bodyRect(body, focalMm, sensorW, sensorH, viewW, viewH, pad);
    if (!rect) continue;
    if (px < rect.x0 || px > rect.x1 || py < rect.y0 || py > rect.y1) continue;
    if (body.z < bestZ) {
      bestZ = body.z;
      bestId = body.id;
    }
  }
  return bestId;
}

/**
 * Front-most drawn body under the point. Null when the point misses every
 * body, including a few pixels of padding, and null for a non-finite input.
 */
export function hitScene(
  px: number,
  py: number,
  focalMm: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
): string | null {
  if (![px, py, focalMm, sensorW, sensorH, viewW, viewH].every(Number.isFinite)) return null;
  if (viewW <= 0 || viewH <= 0) return null;
  const exact = frontMost(px, py, focalMm, sensorW, sensorH, viewW, viewH, 0);
  if (exact) return exact;
  const pad = Math.max(4, viewW * 0.006);
  return frontMost(px, py, focalMm, sensorW, sensorH, viewW, viewH, pad);
}

/** Share of the view whose front-most target is this layer. */
export function layerCoverage(
  id: string,
  focalMm: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
  cols = 40,
  rows = 28,
): number {
  let hits = 0;
  const total = cols * rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const px = ((col + 0.5) / cols) * viewW;
      const py = ((row + 0.5) / rows) * viewH;
      if (hitScene(px, py, focalMm, sensorW, sensorH, viewW, viewH) === id) hits += 1;
    }
  }
  return hits / total;
}

/** Layers that receive at least one sample on this view. */
export function reachableLayers(
  focalMm: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
  cols = 40,
  rows = 28,
): string[] {
  const found = new Set<string>();
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const px = ((col + 0.5) / cols) * viewW;
      const py = ((row + 0.5) / rows) * viewH;
      const id = hitScene(px, py, focalMm, sensorW, sensorH, viewW, viewH);
      if (id) found.add(id);
    }
  }
  return [...found];
}

/** A point, as a fraction of the view, that selects this layer. */
export function aimFor(
  id: string,
  focalMm: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
): { x: number; y: number } {
  const cols = 48;
  const rows = 32;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = (col + 0.5) / cols;
      const y = (row + 0.5) / rows;
      if (hitScene(x * viewW, y * viewH, focalMm, sensorW, sensorH, viewW, viewH) === id) return { x, y };
    }
  }
  throw new Error(`no click reaches ${id}`);
}
