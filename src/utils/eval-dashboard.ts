import type { HistoryExport, LatestExport, ModelScore } from '../lib/public-ledger/evals/types';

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
