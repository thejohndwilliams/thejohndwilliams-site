// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  aggregateEffortCurve,
  effortCurvesFromTraces,
  parseLoopDepth,
  speedupFactor,
  type LoopTrace,
} from '../src/lib/public-ledger/evals/effort';
import { contractsConverged, runLoopRounds } from '../src/lib/public-ledger/evals/loop';
import {
  corpusProvenanceComplete,
  dedupeHashFor,
  engineeringQuestionHashes,
  ledgerQuestionHashes,
  overlappingHashes,
  uniqueDedupeHashes,
} from '../src/lib/public-ledger/evals/corpus';
import { gradeEngineeringTask } from '../src/lib/public-ledger/evals/grade-engineering';
import { emptyLatest, hasScoreLeak, LATEST_KEYS, sameKeys } from '../src/lib/public-ledger/evals/export-shape';
import type { EngineeringCorpus, LatestExport, TaskSet } from '../src/lib/public-ledger/evals/types';
import { effortPlotMarks } from '../src/utils/eval-dashboard';
import { handleFetch } from '../workers/public-ledger-evals/src/index';
import { runNightly } from '../workers/public-ledger-evals/src/runner';
import { MemoryStore } from '../workers/public-ledger-evals/src/store';

const ROOT = process.cwd();
const TASK_SET_PATH = path.join(ROOT, 'src/data/public-ledger/evals/task-set-v1.json');
const CORPUS_PATH = path.join(ROOT, 'src/data/public-ledger/evals/corpus-engineering-v1.json');
const TRACES_PATH = path.join(ROOT, 'src/data/public-ledger/evals/effort-seed-traces.json');
const CURVES_PATH = path.join(ROOT, 'public/data/public-ledger/evals/effort-curves.json');
const LATEST_PATH = path.join(ROOT, 'public/data/public-ledger/evals/latest.json');
const PAGE_PATH = path.join(ROOT, 'src/pages/work/public-ledger/evals/index.astro');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/design-manifest.json'), 'utf8')) as {
  copy: { bannedPhrases: string[] };
};

const taskSet = JSON.parse(fs.readFileSync(TASK_SET_PATH, 'utf8')) as TaskSet;
const corpus = JSON.parse(fs.readFileSync(CORPUS_PATH, 'utf8')) as EngineeringCorpus;
const seed = JSON.parse(fs.readFileSync(TRACES_PATH, 'utf8')) as { traces: LoopTrace[]; label: string };
const curvesFile = JSON.parse(fs.readFileSync(CURVES_PATH, 'utf8')) as {
  source: string;
  label: string;
  curves: LatestExport['effortCurves'];
};
const latest = JSON.parse(fs.readFileSync(LATEST_PATH, 'utf8')) as LatestExport;

function sha256File(file: string) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

describe('k = 1 / 2 / 3 effort curves', () => {
  it('parses only loop depths 1, 2 and 3', () => {
    expect(parseLoopDepth('1')).toBe(1);
    expect(parseLoopDepth('2')).toBe(2);
    expect(parseLoopDepth('3')).toBe(3);
    expect(parseLoopDepth('4')).toBe(1);
    expect(parseLoopDepth(undefined)).toBe(1);
  });

  it('computes speedup, early exit, quality gain and pass rate from traces', () => {
    expect(speedupFactor(3, 1)).toBe(3);
    expect(speedupFactor(2, 2)).toBe(1);
    const curves = effortCurvesFromTraces(seed.traces, true);
    expect(curves).toHaveLength(3);
    expect(curves[0].loopsRequested).toBe(1);
    expect(curves[0].earlyExitRate).toBe(0);
    expect(curves[0].passRate).toBe(0.5);
    expect(curves[0].qualityGain).toBe(0);
    expect(curves[1].earlyExitRate).toBe(0.5);
    expect(curves[1].qualityGain).toBeGreaterThan(0);
    expect(curves[2].loopsRequested).toBe(3);
    expect(curves[2].speedupFactor).toBeGreaterThan(1);
    expect(curves.every((curve) => curve.illustrative)).toBe(true);
    const k2 = aggregateEffortCurve(seed.traces, 2, true, curves[0].passRate);
    expect(k2.wallClockS).toBe(curves[1].wallClockS);
    expect(k2.criticalPathS).toBe(curves[1].criticalPathS);
    expect(k2.qualityScore).toBe(k2.passRate);
  });

  it('matches the committed illustrative seed export and labels it as seed', () => {
    const computed = effortCurvesFromTraces(seed.traces, true);
    expect(curvesFile.source).toBe('illustrative-seed');
    expect(curvesFile.label).toContain('Illustrative seed');
    expect(curvesFile.label).toContain('not production telemetry');
    expect(curvesFile.curves).toEqual(computed);
    expect(latest.effortCurveSource).toBe('illustrative-seed');
    expect(latest.effortCurves).toEqual(computed);
    expect(latest.models).toEqual([]);
    expect(hasScoreLeak(latest)).toBe(false);
    expect(effortPlotMarks(computed)).toHaveLength(3);
  });

  it('stops a loop early when consecutive contracts match', async () => {
    const reply = JSON.stringify({ answer: 'CRITICAL', citations: ['CVE-2022-0342'], abstain: false });
    expect(contractsConverged(reply, reply)).toBe(true);
    let calls = 0;
    const result = await runLoopRounds(3, 'Task L-001', async () => {
      calls += 1;
      return {
        ok: true,
        raw: reply,
        latencyMs: 100,
        tokensIn: 4,
        tokensOut: 4,
        resolvedModel: 'fixture',
      };
    });
    expect(calls).toBe(2);
    expect(result.loopsRequested).toBe(3);
    expect(result.loopsExecuted).toBe(2);
    expect(result.convergedAtRound).toBe(2);
    expect(result.wallClockS).toBe(0.2);
  });
});

describe('engineering corpus provenance and dedupe', () => {
  it('keeps unique hashes, complete provenance and contaminationChecked true', async () => {
    expect(corpus.corpusId).toBe('engineering-v1');
    expect(corpus.contaminationChecked).toBe(true);
    expect(corpus.tasks.length).toBe(16);
    expect(uniqueDedupeHashes(corpus.tasks)).toBe(true);
    for (const task of corpus.tasks) {
      expect(corpusProvenanceComplete(task)).toBe(true);
      expect(task.corpusId).toBe('engineering-v1');
      expect(task.contaminationChecked).toBe(true);
      expect(await dedupeHashFor(task.question, task.key.answer)).toBe(task.dedupeHash);
      expect(gradeEngineeringTask(task, task.key.answer).grade).toBe('pass');
      expect(gradeEngineeringTask(task, 'wrong').grade).toBe('miss');
    }
    const families = new Set(corpus.tasks.map((task) => task.family));
    expect([...families].sort()).toEqual(
      ['design-invariant', 'enforcement-gate', 'policy-gate', 'pr-diff-review', 'verification-gate'].sort(),
    );
  });

  it('does not share question stems with Public Ledger task set v1', async () => {
    const ledger = await ledgerQuestionHashes(taskSet.tasks.map((task) => task.question));
    const engineering = await engineeringQuestionHashes(corpus);
    expect(overlappingHashes(engineering, ledger)).toEqual([]);
    expect(new Set(corpus.tasks.map((task) => task.question)).size).toBe(corpus.tasks.length);
  });
});

describe('phase 2 export, Worker routes and dashboard', () => {
  it('keeps latest export keys aligned and seed curves labeled', () => {
    expect(sameKeys(latest, LATEST_KEYS)).toBe(true);
    expect(latest.schemaVersion).toBe('1.1.0');
    expect(latest.engineeringCorpusId).toBe('engineering-v1');
    expect(latest.engineeringCorpusSha256).toBe(sha256File(CORPUS_PATH));
    const shaped = emptyLatest({
      taskSetSha256: latest.taskSetSha256,
      snapshotRunId: latest.snapshotRunId,
      snapshotSha256: latest.snapshotSha256,
      promptSha256: latest.promptSha256,
      effortCurves: latest.effortCurves,
      engineeringCorpusSha256: latest.engineeringCorpusSha256,
    });
    expect(sameKeys(shaped, LATEST_KEYS)).toBe(true);
    expect(shaped.models).toEqual([]);
  });

  it('serves effort-curves and corpus JSON without a live run', async () => {
    const env = {};
    const curvesRes = await handleFetch(new Request('https://thejohndwilliams.com/api/ledger/evals/effort-curves.json'), env);
    expect(curvesRes.status).toBe(200);
    const curvesBody = await curvesRes.json();
    expect(curvesBody.source).toBe('illustrative-seed');
    expect(curvesBody.curves).toHaveLength(3);

    const corpusRes = await handleFetch(new Request('https://thejohndwilliams.com/api/ledger/evals/corpus.json'), env);
    expect(corpusRes.status).toBe(200);
    const corpusBody = await corpusRes.json();
    expect(corpusBody.corpusId).toBe('engineering-v1');
    expect(corpusBody.tasks).toHaveLength(16);
  });

  it('renders the effort curve and engineering corpus on the dashboard source', () => {
    const page = fs.readFileSync(PAGE_PATH, 'utf8');
    expect(page).toContain('Effort Curve (k = 1 / 2 / 3)');
    expect(page).toContain('data-eval-effort');
    expect(page).toContain('Engineering corpus');
    expect(page).toContain('effortCurveLabel');
    expect(latest.effortCurveLabel).toContain('Illustrative seed');
    expect(page).not.toContain('\u2014');
    const lower = page.toLowerCase();
    for (const phrase of MANIFEST.copy.bannedPhrases) {
      expect(lower, phrase).not.toContain(phrase);
    }
  });

  it('keeps default nightly loop depth at 1 so a capped run still makes one call', async () => {
    const store = new MemoryStore();
    store.control.set('evals_enabled', '1');
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          model: 'fixture',
          choices: [{ message: { content: JSON.stringify({ answer: 'CRITICAL', citations: ['CVE-2022-0342'], abstain: false }) } }],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        }),
        { status: 200 },
      );
    }) as typeof fetch;
    await runNightly(
      {
        EVALS_ENABLED: 'true',
        DAILY_REQUEST_CAP: '1',
        DAILY_TOKEN_CAP: '200000',
        XAI_API_KEY: 'fixture-not-a-secret',
      },
      store,
      taskSet,
      latest.taskSetSha256,
      new Date('2026-12-21T08:17:00Z'),
      fetchImpl,
    );
    expect(calls).toBe(1);
    const items = await store.listItems('EVAL-20261221');
    const ran = items.find((item) => item.grade !== 'not_run');
    expect(ran?.loops_requested).toBe(1);
    expect(ran?.loops_executed).toBe(1);
  });
});
