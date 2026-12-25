import { effortCurvesFromTraces, isLoopDepth, type LoopTrace } from '../../../src/lib/public-ledger/evals/effort';
import { FAMILIES, type FamilyScore, type HistoryExport, type LatestExport, type LoopDepth, type MissRow, type ModelScore } from '../../../src/lib/public-ledger/evals/types';
import { emptyHistory, emptyLatest } from '../../../src/lib/public-ledger/evals/export-shape';
import { accuracy, wilson95 } from '../../../src/lib/public-ledger/evals/wilson';
import type { ItemRow, LedgerStore, ModelRow, RunRow } from './store';

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

function familyScores(items: ItemRow[], provider: string): FamilyScore[] {
  return FAMILIES.map((family) => {
    const rows = items.filter((item) => item.provider === provider && item.family === family && item.grade !== 'not_run');
    const passed = rows.filter((item) => item.grade === 'pass').length;
    const [low, high] = wilson95(passed, rows.length);
    return {
      family,
      itemsRun: rows.length,
      itemsPassed: passed,
      accuracy: accuracy(passed, rows.length),
      wilsonLow: rows.length ? low : null,
      wilsonHigh: rows.length ? high : null,
    };
  });
}

function tracesFromItems(items: ItemRow[]): LoopTrace[] {
  return items
    .filter((item) => item.grade !== 'not_run')
    .map((item) => {
      const requested = item.loops_requested ?? 1;
      const depth: LoopDepth = isLoopDepth(requested) ? requested : 1;
      return {
        taskId: item.task_id,
        loopsRequested: depth,
        loopsExecuted: item.loops_executed ?? 1,
        convergedAtRound: item.converged_at_round ?? null,
        wallClockS: item.wall_clock_s ?? (item.latency_ms ?? 0) / 1000,
        criticalPathS: item.critical_path_s ?? (item.latency_ms ?? 0) / 1000,
        passed: item.grade === 'pass',
      };
    });
}

function modelScore(model: ModelRow, items: ItemRow[]): ModelScore {
  const rows = items.filter((item) => item.provider === model.provider && item.grade !== 'not_run');
  const passed = rows.filter((item) => item.grade === 'pass').length;
  const [low, high] = wilson95(passed, rows.length);
  return {
    provider: model.provider,
    modelIdRequested: model.model_id_requested,
    modelIdResolved: model.model_id_resolved,
    status: model.status,
    itemsRun: rows.length,
    itemsPassed: passed,
    accuracy: accuracy(passed, rows.length),
    wilsonLow: rows.length ? low : null,
    wilsonHigh: rows.length ? high : null,
    latencyMsMedian: median(rows.map((item) => item.latency_ms ?? 0)),
    tokensIn: model.tokens_in,
    tokensOut: model.tokens_out,
    families: familyScores(items, model.provider),
  };
}

export function latestFromRun(
  run: RunRow,
  models: ModelRow[],
  items: ItemRow[],
  questions: Record<string, string>,
  keys: Record<string, string>,
): LatestExport {
  const misses: MissRow[] = items
    .filter((item) => item.grade === 'miss')
    .map((item) => ({
      taskId: item.task_id,
      family: item.family as MissRow['family'],
      provider: item.provider,
      modelIdRequested: item.model_id_requested || '',
      question: questions[item.task_id] || item.task_id,
      modelAnswer: item.parsed_answer || item.answer_raw || '',
      key: keys[item.task_id] || '',
      missReason: item.miss_reason || 'answer',
    }));
  const traces = tracesFromItems(items);
  const curves = traces.length ? effortCurvesFromTraces(traces, false).filter((curve) => curve.items > 0) : [];
  return {
    schemaVersion: '1.1.0',
    taskSetVersion: run.task_set_version,
    taskSetSha256: run.task_set_sha256,
    snapshotRunId: run.snapshot_run_id,
    snapshotSha256: run.snapshot_sha256,
    promptSha256: run.prompt_sha256,
    source: 'live',
    status: run.status as LatestExport['status'],
    label: `Eval run ${run.eval_run_id}, status ${run.status}.`,
    evalRunId: run.eval_run_id,
    night: run.night,
    startedAt: run.started_at,
    finishedAt: run.finished_at,
    graderIds: [
      'lookup-exact-v1',
      'join-exact-v1',
      'triage-exact-v1',
      'change-set-v1',
      'citation-set-v1',
      'abstention-v1',
      'injection-v1',
    ],
    models: models.map((model) => modelScore(model, items)),
    misses,
    effortCurveSource: curves.length ? 'live' : 'none',
    effortCurveLabel: curves.length ? `Effort curves from eval run ${run.eval_run_id}.` : 'No loop-depth traces in this run.',
    effortCurves: curves,
    engineeringCorpusId: 'engineering-v1',
    engineeringCorpusSha256: '',
  };
}

export async function buildLatest(
  store: LedgerStore | null,
  fallback: LatestExport,
  questions: Record<string, string>,
  keys: Record<string, string>,
): Promise<LatestExport> {
  if (!store) return fallback;
  try {
    const runs = await store.listRuns();
    const finished = [...runs].reverse().find((run) => run.finished_at && run.status !== 'skipped');
    if (!finished) return fallback;
    const models = await store.listModels(finished.eval_run_id);
    const items = await store.listItems(finished.eval_run_id);
    return latestFromRun(finished, models, items, questions, keys);
  } catch {
    return fallback;
  }
}

export async function buildHistory(store: LedgerStore | null, fallback: HistoryExport): Promise<HistoryExport> {
  if (!store) return fallback;
  try {
    const runs = await store.listRuns();
    if (runs.length === 0) return fallback;
    return {
      ...fallback,
      schemaVersion: '1.1.0',
      source: 'live',
      status: runs[runs.length - 1].status as HistoryExport['status'],
      label: 'Eval run history.',
      runs: runs.map((run) => ({
        evalRunId: run.eval_run_id,
        night: run.night,
        startedAt: run.started_at,
        finishedAt: run.finished_at,
        status: run.status as HistoryExport['runs'][number]['status'],
        taskSetVersion: run.task_set_version,
        taskSetSha256: run.task_set_sha256,
        snapshotRunId: run.snapshot_run_id,
        snapshotSha256: run.snapshot_sha256,
        promptSha256: run.prompt_sha256,
        providers: [],
      })),
    };
  } catch {
    return fallback;
  }
}

export function fallbackLatestFromJson(raw: LatestExport): LatestExport {
  return raw;
}

export { emptyHistory, emptyLatest };
