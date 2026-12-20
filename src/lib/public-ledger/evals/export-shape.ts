import {
  EVAL_SCHEMA_VERSION,
  GRADER_IDS,
  NO_LIVE_RUN_LABEL,
  TASK_SET_VERSION,
  type HistoryExport,
  type LatestExport,
} from './types';

export const LATEST_KEYS = [
  'schemaVersion',
  'taskSetVersion',
  'taskSetSha256',
  'snapshotRunId',
  'snapshotSha256',
  'promptSha256',
  'source',
  'status',
  'label',
  'evalRunId',
  'night',
  'startedAt',
  'finishedAt',
  'graderIds',
  'models',
  'misses',
] as const;

export const HISTORY_KEYS = [
  'schemaVersion',
  'taskSetVersion',
  'taskSetSha256',
  'snapshotRunId',
  'snapshotSha256',
  'source',
  'status',
  'label',
  'runs',
] as const;

export function emptyLatest(meta: {
  taskSetSha256: string;
  snapshotRunId: string;
  snapshotSha256: string;
  promptSha256: string;
}): LatestExport {
  return {
    schemaVersion: EVAL_SCHEMA_VERSION,
    taskSetVersion: TASK_SET_VERSION,
    taskSetSha256: meta.taskSetSha256,
    snapshotRunId: meta.snapshotRunId,
    snapshotSha256: meta.snapshotSha256,
    promptSha256: meta.promptSha256,
    source: 'static-fallback',
    status: 'no-live-run',
    label: NO_LIVE_RUN_LABEL,
    evalRunId: null,
    night: null,
    startedAt: null,
    finishedAt: null,
    graderIds: [...GRADER_IDS],
    models: [],
    misses: [],
  };
}

export function emptyHistory(meta: {
  taskSetSha256: string;
  snapshotRunId: string;
  snapshotSha256: string;
}): HistoryExport {
  return {
    schemaVersion: EVAL_SCHEMA_VERSION,
    taskSetVersion: TASK_SET_VERSION,
    taskSetSha256: meta.taskSetSha256,
    snapshotRunId: meta.snapshotRunId,
    snapshotSha256: meta.snapshotSha256,
    source: 'static-fallback',
    status: 'no-live-run',
    label: NO_LIVE_RUN_LABEL,
    runs: [],
  };
}

export function sameKeys(actual: object, expected: readonly string[]): boolean {
  return Object.keys(actual).join(',') === expected.join(',');
}

export function hasScoreLeak(latest: LatestExport): boolean {
  if (latest.status === 'no-live-run' && latest.models.length > 0) return true;
  if (latest.status === 'no-live-run' && latest.misses.length > 0) return true;
  return latest.models.some(
    (model) =>
      model.itemsRun > 0 ||
      model.itemsPassed > 0 ||
      model.accuracy !== null ||
      model.wilsonLow !== null ||
      model.wilsonHigh !== null,
  );
}
