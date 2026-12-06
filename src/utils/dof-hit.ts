/**
 * Screen hit tests for the staged scene. A click lands on the front-most
 * layer whose drawn body is within reach, so the glass and the outer trees
 * can win instead of the figure always taking the point.
 */

export const SCENE_YCAM = 0.92;

export interface HitSample {
  id: string;
  z: number;
  x: number;
  y: number;
  /** World-space reach, in metres, around this sample. */
  reach: number;
}

export const SCENE_HITS: readonly HitSample[] = [
  { id: 'glass', z: 1.5, x: -0.28, y: 0.95, reach: 0.22 },
  { id: 'glass', z: 1.5, x: -0.28, y: 0.7, reach: 0.16 },
  { id: 'chair', z: 2.2, x: 0.55, y: 0.5, reach: 0.28 },
  { id: 'figure', z: 4, x: 0, y: 1.1, reach: 0.34 },
  { id: 'figure', z: 4, x: 0, y: 0.4, reach: 0.28 },
  { id: 'arch', z: 7, x: -1.2, y: 1.6, reach: 0.45 },
  { id: 'arch', z: 7, x: 1.2, y: 1.6, reach: 0.45 },
  { id: 'arch', z: 7, x: 0, y: 2.8, reach: 0.4 },
  { id: 'colonnade', z: 10, x: -4.5, y: 1.7, reach: 0.4 },
  { id: 'colonnade', z: 10, x: 4.5, y: 1.7, reach: 0.4 },
  { id: 'colonnade', z: 10, x: -1.5, y: 1.7, reach: 0.35 },
  { id: 'colonnade', z: 10, x: 1.5, y: 1.7, reach: 0.35 },
  { id: 'trees', z: 18, x: -7, y: 4, reach: 2.2 },
  { id: 'trees', z: 18, x: -3.5, y: 5, reach: 2.2 },
  { id: 'trees', z: 18, x: 5.5, y: 5, reach: 2.2 },
  { id: 'trees', z: 18, x: 9, y: 4, reach: 2.2 },
  { id: 'trees', z: 18, x: 13, y: 5, reach: 2.4 },
  { id: 'hills', z: 50, x: -30, y: 6, reach: 12 },
  { id: 'hills', z: 50, x: 0, y: 4, reach: 10 },
  { id: 'hills', z: 50, x: 40, y: 8, reach: 12 },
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

export function metresPerPixel(
  z: number,
  focalMm: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
): number {
  const scale = Math.max(viewW / sensorW, viewH / sensorH);
  const ppm = (focalMm / z) * scale;
  return ppm > 0 ? 1 / ppm : Number.POSITIVE_INFINITY;
}

/**
 * Front-most sample within reach of the point. Null when the point is
 * far from every body.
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
  let bestId: string | null = null;
  let bestZ = Number.POSITIVE_INFINITY;
  for (const sample of SCENE_HITS) {
    const [sx, sy] = projectScene(sample.x, sample.y, sample.z, focalMm, sensorW, sensorH, viewW, viewH);
    const reachPx = sample.reach / metresPerPixel(sample.z, focalMm, sensorW, sensorH, viewW, viewH);
    const dx = px - sx;
    const dy = py - sy;
    if (dx * dx + dy * dy > reachPx * reachPx) continue;
    if (sample.z < bestZ) {
      bestZ = sample.z;
      bestId = sample.id;
    }
  }
  return bestId;
}

/** CSS fraction (0 to 1) of a sample, for tests and click placement. */
export function sampleFraction(
  sample: HitSample,
  focalMm: number,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number,
): { x: number; y: number } {
  const [sx, sy] = projectScene(sample.x, sample.y, sample.z, focalMm, sensorW, sensorH, viewW, viewH);
  return { x: sx / viewW, y: sy / viewH };
}
