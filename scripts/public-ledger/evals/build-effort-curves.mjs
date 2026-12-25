#!/usr/bin/env node
/**
 * Aggregate illustrative k = 1 / 2 / 3 effort curves from seed traces.
 * These figures are not a live Worker run.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const TRACES = path.join(ROOT, 'src/data/public-ledger/evals/effort-seed-traces.json');
const OUT = path.join(ROOT, 'public/data/public-ledger/evals/effort-curves.json');

const LABEL =
  'Illustrative seed figures. No live eval run yet. These curves are not production telemetry.';

function mean(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

function speedup(requested, executed) {
  if (executed <= 0) return 0;
  return requested / executed;
}

function aggregate(traces, loopsRequested, baselinePassRate) {
  const rows = traces.filter((trace) => trace.loopsRequested === loopsRequested);
  const executed = mean(rows.map((row) => row.loopsExecuted));
  const converged = rows.map((row) => row.convergedAtRound).filter((value) => typeof value === 'number');
  const wall = mean(rows.map((row) => row.wallClockS));
  const critical = mean(rows.map((row) => row.criticalPathS));
  const passed = rows.filter((row) => row.passed).length;
  const passRate = rows.length ? passed / rows.length : 0;
  const early = rows.length ? rows.filter((row) => row.loopsExecuted < row.loopsRequested).length / rows.length : 0;
  const speed = mean(rows.map((row) => speedup(row.loopsRequested, row.loopsExecuted)));
  const baseline = baselinePassRate ?? passRate;
  return {
    loopsRequested,
    loopsExecuted: round3(executed),
    convergedAtRound: converged.length ? round3(mean(converged)) : null,
    earlyExitRate: round3(early),
    wallClockS: round3(wall),
    criticalPathS: round3(critical),
    speedupFactor: round3(speed),
    qualityScore: round3(passRate),
    passRate: round3(passRate),
    qualityGain: round3(passRate - baseline),
    items: rows.length,
    illustrative: true,
  };
}

function main() {
  const seed = JSON.parse(readFileSync(TRACES, 'utf8'));
  const k1 = aggregate(seed.traces, 1, null);
  const curves = [k1, aggregate(seed.traces, 2, k1.passRate), aggregate(seed.traces, 3, k1.passRate)];
  const body = {
    schemaVersion: '1.1.0',
    source: 'illustrative-seed',
    status: 'no-live-run',
    label: LABEL,
    tracesSha256: createHash('sha256').update(readFileSync(TRACES)).digest('hex'),
    curves,
  };
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(body, null, 2)}\n`);
  process.stdout.write(`effort curves ${curves.length}\n`);
}

main();
