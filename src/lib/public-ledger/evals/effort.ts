import type { EffortCurvePoint, LoopDepth } from './types';

export const LOOP_DEPTHS = [1, 2, 3] as const;

export interface LoopTrace {
  taskId: string;
  loopsRequested: LoopDepth;
  loopsExecuted: number;
  convergedAtRound: number | null;
  wallClockS: number;
  criticalPathS: number;
  passed: boolean;
}

export type { EffortCurvePoint };

export function isLoopDepth(value: number): value is LoopDepth {
  return value === 1 || value === 2 || value === 3;
}

export function parseLoopDepth(raw: string | undefined, fallback: LoopDepth = 1): LoopDepth {
  const n = Number(raw);
  return isLoopDepth(n) ? n : fallback;
}

export function earlyExit(trace: LoopTrace): boolean {
  return trace.loopsExecuted < trace.loopsRequested;
}

/** Requested depth over executed rounds. Early exit raises the factor above 1. */
export function speedupFactor(loopsRequested: number, loopsExecuted: number): number {
  if (loopsExecuted <= 0) return 0;
  return loopsRequested / loopsExecuted;
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function aggregateEffortCurve(
  traces: LoopTrace[],
  loopsRequested: LoopDepth,
  illustrative: boolean,
  baselinePassRate: number | null,
): EffortCurvePoint {
  const rows = traces.filter((trace) => trace.loopsRequested === loopsRequested);
  const executed = mean(rows.map((row) => row.loopsExecuted)) ?? 0;
  const converged = rows
    .map((row) => row.convergedAtRound)
    .filter((value): value is number => typeof value === 'number');
  const wall = mean(rows.map((row) => row.wallClockS)) ?? 0;
  const critical = mean(rows.map((row) => row.criticalPathS)) ?? 0;
  const passed = rows.filter((row) => row.passed).length;
  const passRate = rows.length ? passed / rows.length : 0;
  const early = rows.length ? rows.filter(earlyExit).length / rows.length : 0;
  const speed = mean(rows.map((row) => speedupFactor(row.loopsRequested, row.loopsExecuted))) ?? 0;
  const baseline = baselinePassRate ?? passRate;
  return {
    loopsRequested,
    loopsExecuted: round3(executed),
    convergedAtRound: converged.length ? round3(mean(converged) ?? 0) : null,
    earlyExitRate: round3(early),
    wallClockS: round3(wall),
    criticalPathS: round3(critical),
    speedupFactor: round3(speed),
    qualityScore: round3(passRate),
    passRate: round3(passRate),
    qualityGain: round3(passRate - baseline),
    items: rows.length,
    illustrative,
  };
}

export function effortCurvesFromTraces(traces: LoopTrace[], illustrative: boolean): EffortCurvePoint[] {
  const k1 = aggregateEffortCurve(traces, 1, illustrative, null);
  return LOOP_DEPTHS.map((depth) =>
    depth === 1 ? k1 : aggregateEffortCurve(traces, depth, illustrative, k1.passRate),
  );
}

export const ILLUSTRATIVE_SEED_LABEL =
  'Illustrative seed figures. No live eval run yet. These curves are not production telemetry.';
