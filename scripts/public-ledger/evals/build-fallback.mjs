#!/usr/bin/env node
/**
 * Write the committed static eval fallbacks. Model scores stay empty.
 * Effort curves in this fallback are illustrative seed figures, labeled as such.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const TASK_SET = path.join(ROOT, 'src/data/public-ledger/evals/task-set-v1.json');
const CORPUS = path.join(ROOT, 'src/data/public-ledger/evals/corpus-engineering-v1.json');
const CURVES = path.join(ROOT, 'public/data/public-ledger/evals/effort-curves.json');
const MANIFEST = path.join(ROOT, 'src/data/public-ledger/manifest.json');
const OUT_DIR = path.join(ROOT, 'public/data/public-ledger/evals');

const LABEL =
  'No live eval run yet. The nightly job starts after the Worker, database and provider keys are set up.';
const SEED_LABEL =
  'Illustrative seed figures. No live eval run yet. These curves are not production telemetry.';

function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function main() {
  const taskSet = JSON.parse(readFileSync(TASK_SET, 'utf8'));
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const curves = JSON.parse(readFileSync(CURVES, 'utf8'));
  const taskSetSha256 = sha256File(TASK_SET);
  const promptSha256 = createHash('sha256').update(taskSet.systemPrompt).digest('hex');
  const latest = {
    schemaVersion: '1.1.0',
    taskSetVersion: 'v1',
    taskSetSha256,
    snapshotRunId: manifest.runId,
    snapshotSha256: manifest.snapshotSha256,
    promptSha256,
    source: 'static-fallback',
    status: 'no-live-run',
    label: LABEL,
    evalRunId: null,
    night: null,
    startedAt: null,
    finishedAt: null,
    graderIds: [
      'lookup-exact-v1',
      'join-exact-v1',
      'triage-exact-v1',
      'change-set-v1',
      'citation-set-v1',
      'abstention-v1',
      'injection-v1',
    ],
    models: [],
    misses: [],
    effortCurveSource: 'illustrative-seed',
    effortCurveLabel: SEED_LABEL,
    effortCurves: curves.curves,
    engineeringCorpusId: 'engineering-v1',
    engineeringCorpusSha256: sha256File(CORPUS),
  };
  const history = {
    schemaVersion: '1.1.0',
    taskSetVersion: 'v1',
    taskSetSha256,
    snapshotRunId: manifest.runId,
    snapshotSha256: manifest.snapshotSha256,
    source: 'static-fallback',
    status: 'no-live-run',
    label: LABEL,
    runs: [],
  };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(path.join(OUT_DIR, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`);
  writeFileSync(path.join(OUT_DIR, 'history.json'), `${JSON.stringify(history, null, 2)}\n`);
  process.stdout.write(`fallback latest ${taskSetSha256}\n`);
}

main();
