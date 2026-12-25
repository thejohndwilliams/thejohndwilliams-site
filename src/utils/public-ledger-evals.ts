import latest from '../../public/data/public-ledger/evals/latest.json';
import history from '../../public/data/public-ledger/evals/history.json';
import effortCurves from '../../public/data/public-ledger/evals/effort-curves.json';
import taskSet from '../data/public-ledger/evals/task-set-v1.json';
import engineeringCorpus from '../data/public-ledger/evals/corpus-engineering-v1.json';
import type { EngineeringCorpus, HistoryExport, LatestExport, TaskSet } from '../lib/public-ledger/evals/types';

export const evalLatest = latest as LatestExport;
export const evalHistory = history as HistoryExport;
export const evalTaskSet = taskSet as TaskSet;
export const evalEffortCurves = effortCurves;
export const evalEngineeringCorpus = engineeringCorpus as EngineeringCorpus;

export function familyCounts(set: TaskSet = evalTaskSet): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const family of set.families) counts[family] = 0;
  for (const task of set.tasks) counts[task.family] = (counts[task.family] || 0) + 1;
  return counts;
}

export function formatPct(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'n/a';
  return `${(value * 100).toFixed(1)}%`;
}

export function formatWilson(low: number | null | undefined, high: number | null | undefined): string {
  if (typeof low !== 'number' || typeof high !== 'number') return 'n/a';
  return `${(low * 100).toFixed(1)} to ${(high * 100).toFixed(1)}`;
}

export function shortHash(value: string | null | undefined): string {
  if (!value) return 'n/a';
  return value.slice(0, 12);
}
