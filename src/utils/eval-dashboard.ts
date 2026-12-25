import type { EffortCurvePoint, HistoryExport, LatestExport, ModelScore } from '../lib/public-ledger/evals/types';

export const EVAL_PROVIDERS = ['xai', 'openai', 'google-gemini', 'anthropic'] as const;

export interface EvalKpi {
  passRate: number | null;
  regressions: number | null;
  lastRun: string | null;
}

export function kpiFromLatest(latest: LatestExport, history: HistoryExport): EvalKpi {
  if (!latest.models.length) {
    return { passRate: null, regressions: null, lastRun: latest.finishedAt };
  }
  const itemsRun = latest.models.reduce((sum, model) => sum + model.itemsRun, 0);
  const itemsPassed = latest.models.reduce((sum, model) => sum + model.itemsPassed, 0);
  const passRate = itemsRun > 0 ? itemsPassed / itemsRun : null;
  let regressions: number | null = null;
  if (history.runs.length >= 2) {
    regressions = latest.misses.length;
  }
  return { passRate, regressions, lastRun: latest.finishedAt };
}

export function familyAccuracy(model: ModelScore | undefined, family: string): number | null {
  const row = model?.families?.find((item) => item.family === family);
  return row?.accuracy ?? null;
}

export function heatLevel(accuracy: number | null): 'empty' | 'low' | 'mid' | 'high' {
  if (accuracy == null) return 'empty';
  if (accuracy < 0.5) return 'low';
  if (accuracy < 0.85) return 'mid';
  return 'high';
}

export interface EffortPlotMark {
  k: number;
  x: number;
  wallY: number;
  qualityY: number;
  earlyY: number;
  wallClockS: number;
  qualityScore: number;
  earlyExitRate: number;
}

export function effortPlotMarks(curves: EffortCurvePoint[]): EffortPlotMark[] {
  const maxWall = Math.max(0.1, ...curves.map((curve) => curve.wallClockS));
  const xs = [140, 320, 500];
  return curves.map((curve, index) => {
    const x = xs[index] ?? 140 + index * 180;
    return {
      k: curve.loopsRequested,
      x,
      wallY: 150 - (curve.wallClockS / maxWall) * 110,
      qualityY: 150 - curve.qualityScore * 110,
      earlyY: 150 - curve.earlyExitRate * 110,
      wallClockS: curve.wallClockS,
      qualityScore: curve.qualityScore,
      earlyExitRate: curve.earlyExitRate,
    };
  });
}

export function polyline(marks: EffortPlotMark[], key: 'wallY' | 'qualityY' | 'earlyY'): string {
  return marks.map((mark) => `${mark.x},${mark[key]}`).join(' ');
}
