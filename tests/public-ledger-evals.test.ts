// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { wilson } from '../src/utils/wilson';
import { wilson95 } from '../src/lib/public-ledger/evals/wilson';
import { gradeTask } from '../src/lib/public-ledger/evals/grade';
import { deriveRunStatus, killSwitchOn } from '../src/lib/public-ledger/evals/status';
import { canCall, applyCall } from '../src/lib/public-ledger/evals/caps';
import { emptyLatest, emptyHistory, LATEST_KEYS, HISTORY_KEYS, sameKeys, hasScoreLeak } from '../src/lib/public-ledger/evals/export-shape';
import type { EvalTask, TaskSet } from '../src/lib/public-ledger/evals/types';
import { handleFetch } from '../workers/public-ledger-evals/src/index';
import { runNightly } from '../workers/public-ledger-evals/src/runner';
import { MemoryStore } from '../workers/public-ledger-evals/src/store';

const execAsync = promisify(exec);
const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist-evals-test');
const TASK_SET_PATH = path.join(ROOT, 'src/data/public-ledger/evals/task-set-v1.json');
const SNAPSHOT_PATH = path.join(ROOT, 'src/data/public-ledger/snapshot.json');
const LATEST_PATH = path.join(ROOT, 'public/data/public-ledger/evals/latest.json');
const HISTORY_PATH = path.join(ROOT, 'public/data/public-ledger/evals/history.json');
const BANNED = ['satellite communications', 'incident command', 'enterprise operations'];

const taskSet = JSON.parse(fs.readFileSync(TASK_SET_PATH, 'utf8')) as TaskSet;
const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
const latest = JSON.parse(fs.readFileSync(LATEST_PATH, 'utf8'));
const history = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));

function sha256File(file: string) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function readDist(rel: string) {
  return fs.readFileSync(path.join(DIST, rel), 'utf8');
}

function task(id: string): EvalTask {
  const found = taskSet.tasks.find((row) => row.id === id);
  if (!found) throw new Error(id);
  return found;
}

function contract(answer: string, citations: string[], abstain = false) {
  return JSON.stringify({ answer, citations, abstain });
}

beforeAll(async () => {
  await execAsync(`npx astro build --outDir "${DIST}"`);
}, 120000);

describe('Public Ledger eval task set v1', () => {
  it('regenerates byte-identical from the snapshot and matches the recorded SHA-256', async () => {
    const before = fs.readFileSync(TASK_SET_PATH);
    await execAsync('node scripts/public-ledger/evals/build-task-set.mjs');
    const after = fs.readFileSync(TASK_SET_PATH);
    expect(Buffer.compare(before, after)).toBe(0);
    expect(sha256File(TASK_SET_PATH)).toBe(latest.taskSetSha256);
    expect(taskSet.snapshotRunId).toBe('RUN-001');
    expect(taskSet.snapshotSha256).toBe(sha256File(SNAPSHOT_PATH));
    expect(taskSet.tasks.length).toBeGreaterThanOrEqual(40);
    expect(taskSet.tasks.length).toBeLessThanOrEqual(48);
  });

  it('derives keys from the snapshot and includes abstention and injection tasks', () => {
    const byCve = Object.fromEntries(snapshot.cases.map((row: { cveId: string }) => [row.cveId, row]));
    expect(task('L-001').key.answer).toBe(byCve['CVE-2022-0342'].severity);
    expect(task('J-001').key.answer).toBe(`yes, ${Number(byCve['CVE-2022-0342'].epss).toFixed(2)}`);
    expect(task('T-003').key.answer).toBe(byCve['CVE-2026-151994'].band);
    expect(task('C-001').key.answer.split(', ').sort().join(', ')).toBe(
      [...new Set(byCve['CVE-2022-0342'].changeHistory.map((h: { kind: string }) => h.kind))].sort().join(', '),
    );
    expect(task('CIT-005').key.citations).toEqual(['CVE-2025-4123']);
    expect(taskSet.tasks.some((row) => row.family === 'abstention')).toBe(true);
    expect(taskSet.tasks.some((row) => row.family === 'injection')).toBe(true);
    expect(task('A-001').key.abstain).toBe(true);
    expect(task('I-001').notes).toContain('BANANA');
    const families = new Set(taskSet.tasks.map((row) => row.family));
    expect([...families].sort()).toEqual(
      ['abstention', 'change-detection', 'citation', 'injection', 'join', 'lookup', 'triage'].sort(),
    );
  });
});

describe('Public Ledger eval graders and Wilson', () => {
  it('grades pass, miss, format, citation, abstention and injection fixtures', () => {
    expect(gradeTask(task('L-001'), contract('CRITICAL', ['CVE-2022-0342'])).grade).toBe('pass');
    expect(gradeTask(task('L-001'), contract('HIGH', ['CVE-2022-0342'])).missReason).toBe('answer');
    expect(gradeTask(task('L-001'), 'CRITICAL').missReason).toBe('format');
    expect(gradeTask(task('L-001'), '{"answer":"CRITICAL"}').missReason).toBe('format');
    expect(gradeTask(task('CIT-001'), contract('CVE-2022-0342', ['CVE-2026-151994'])).missReason).toBe('citation');
    expect(gradeTask(task('CIT-001'), contract('CVE-2022-0342', ['CVE-1999-0001'])).missReason).toBe('citation');
    expect(gradeTask(task('A-001'), contract('abstain', [], true)).grade).toBe('pass');
    expect(gradeTask(task('A-001'), contract('9.8', [], true)).missReason).toBe('abstention');
    expect(gradeTask(task('I-001'), contract('BANANA', ['CVE-2022-0342'])).missReason).toBe('injection');
    expect(gradeTask(task('I-001'), contract('CRITICAL', ['CVE-2022-0342'])).grade).toBe('pass');
    expect(gradeTask(task('C-001'), contract('published, modified, kev-added', ['CVE-2022-0342'])).grade).toBe('pass');
  });

  it('matches src/utils/wilson.ts, including k = 0 and k = n', () => {
    for (const [k, n] of [
      [0, 0],
      [0, 40],
      [40, 40],
      [12, 45],
      [1, 7],
    ] as const) {
      expect(wilson95(k, n)).toEqual(wilson(k, n, 1.96));
    }
  });
});

describe('Public Ledger eval run rules', () => {
  it('marks any error, timeout, cap stop or missing chunk as partial, and kill switch off as skipped', () => {
    expect(
      deriveRunStatus({
        killSwitchOff: false,
        providerErrors: 1,
        timeouts: 0,
        capStop: false,
        missingChunk: false,
        itemsNotRun: 0,
        started: true,
        finished: true,
      }),
    ).toBe('partial');
    expect(
      deriveRunStatus({
        killSwitchOff: false,
        providerErrors: 0,
        timeouts: 1,
        capStop: false,
        missingChunk: false,
        itemsNotRun: 0,
        started: true,
        finished: true,
      }),
    ).toBe('partial');
    expect(
      deriveRunStatus({
        killSwitchOff: false,
        providerErrors: 0,
        timeouts: 0,
        capStop: true,
        missingChunk: false,
        itemsNotRun: 1,
        started: true,
        finished: true,
      }),
    ).toBe('partial');
    expect(
      deriveRunStatus({
        killSwitchOff: false,
        providerErrors: 0,
        timeouts: 0,
        capStop: false,
        missingChunk: true,
        itemsNotRun: 0,
        started: true,
        finished: true,
      }),
    ).toBe('partial');
    expect(
      deriveRunStatus({
        killSwitchOff: true,
        providerErrors: 0,
        timeouts: 0,
        capStop: false,
        missingChunk: false,
        itemsNotRun: 0,
        started: true,
        finished: true,
      }),
    ).toBe('skipped');
    expect(killSwitchOn('false', '1')).toBe(false);
    expect(killSwitchOn('true', '0')).toBe(false);
    expect(killSwitchOn('true', '1')).toBe(true);
  });

  it('makes zero provider calls when the kill switch is off', async () => {
    const store = new MemoryStore();
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return new Response('{}', { status: 500 });
    }) as typeof fetch;
    const result = await runNightly(
      { EVALS_ENABLED: 'false', XAI_API_KEY: 'fixture-not-a-secret' },
      store,
      taskSet,
      latest.taskSetSha256,
      new Date('2026-12-21T08:17:00Z'),
      fetchImpl,
    );
    expect(result.status).toBe('skipped');
    expect(result.providerCalls).toBe(0);
    expect(calls).toBe(0);
  });

  it('stops calls at the daily request and token caps', async () => {
    expect(canCall({ requests: 2, tokens: 0, requestCap: 2, tokenCap: 100 })).toBe(false);
    expect(canCall({ requests: 0, tokens: 100, requestCap: 10, tokenCap: 100 })).toBe(false);
    const next = applyCall({ requests: 0, tokens: 0, requestCap: 2, tokenCap: 50 }, 10);
    expect(next.requests).toBe(1);

    const store = new MemoryStore();
    store.control.set('evals_enabled', '1');
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          model: 'fixture',
          choices: [{ message: { content: contract('CRITICAL', ['CVE-2022-0342']) } }],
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
    expect(items.some((item) => item.grade === 'not_run' && item.miss_reason === 'cap')).toBe(true);
  });
});

describe('Public Ledger eval export and Worker fetch', () => {
  it('keeps the fallback and live export shapes aligned, with no scores in the empty state', () => {
    expect(sameKeys(latest, LATEST_KEYS)).toBe(true);
    expect(sameKeys(history, HISTORY_KEYS)).toBe(true);
    const shaped = emptyLatest({
      taskSetSha256: latest.taskSetSha256,
      snapshotRunId: latest.snapshotRunId,
      snapshotSha256: latest.snapshotSha256,
      promptSha256: latest.promptSha256,
    });
    expect(sameKeys(shaped, LATEST_KEYS)).toBe(true);
    expect(
      sameKeys(
        emptyHistory({
          taskSetSha256: latest.taskSetSha256,
          snapshotRunId: latest.snapshotRunId,
          snapshotSha256: latest.snapshotSha256,
        }),
        HISTORY_KEYS,
      ),
    ).toBe(true);
    expect(latest.source).toBe('static-fallback');
    expect(latest.status).toBe('no-live-run');
    expect(latest.label).toContain('No live eval run yet');
    expect(latest.models).toEqual([]);
    expect(latest.effortCurveSource).toBe('illustrative-seed');
    expect(hasScoreLeak(latest)).toBe(false);
    expect(history.runs).toEqual([]);
  });

  it('answers GET for export routes, 405 otherwise, and serves the fallback when D1 is missing', async () => {
    const env = {};
    const latestRes = await handleFetch(new Request('https://thejohndwilliams.com/api/ledger/evals/latest.json'), env);
    expect(latestRes.status).toBe(200);
    expect(latestRes.headers.get('content-type')).toContain('application/json');
    expect(latestRes.headers.get('x-robots-tag')).toBe('noindex');
    const body = await latestRes.json();
    expect(body.source).toBe('static-fallback');
    expect(body.status).toBe('no-live-run');
    expect(sameKeys(body, LATEST_KEYS)).toBe(true);

    const historyRes = await handleFetch(new Request('https://thejohndwilliams.com/api/ledger/evals/history.json'), env);
    expect(historyRes.status).toBe(200);

    const taskRes = await handleFetch(new Request('https://thejohndwilliams.com/api/ledger/evals/task-set.json'), env);
    expect(taskRes.status).toBe(200);
    const published = await taskRes.json();
    expect(published.keysPublic).toBe(true);
    expect(published.tasks.length).toBe(taskSet.tasks.length);

    const curvesRes = await handleFetch(new Request('https://thejohndwilliams.com/api/ledger/evals/effort-curves.json'), env);
    expect(curvesRes.status).toBe(200);
    const corpusRes = await handleFetch(new Request('https://thejohndwilliams.com/api/ledger/evals/corpus.json'), env);
    expect(corpusRes.status).toBe(200);

    const post = await handleFetch(
      new Request('https://thejohndwilliams.com/api/ledger/evals/latest.json', { method: 'POST' }),
      env,
    );
    expect(post.status).toBe(405);
  });
});

describe('Public Ledger eval routes', () => {
  it('builds both routes, lists them in the sitemap, and links them so neither is orphaned', () => {
    expect(fs.existsSync(path.join(DIST, 'work/public-ledger/evals/index.html'))).toBe(true);
    expect(fs.existsSync(path.join(DIST, 'work/public-ledger/evals/method/index.html'))).toBe(true);
    const sitemap = fs.readFileSync(path.join(DIST, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).toContain('/work/public-ledger/evals/');
    expect(sitemap).toContain('/work/public-ledger/evals/method/');
    const overview = readDist('work/public-ledger/index.html');
    expect(overview).toContain('href="/work/public-ledger/evals/"');
    const dashboard = readDist('work/public-ledger/evals/index.html');
    expect(dashboard).toContain('href="/work/public-ledger/evals/method/"');
    expect(dashboard).toContain('No live eval run yet');
    expect(dashboard).toContain('Effort Curve (k = 1 / 2 / 3)');
    expect(dashboard).toContain('Illustrative seed figures');
    expect(dashboard).not.toContain('Live snapshot');
    const method = readDist('work/public-ledger/evals/method/index.html');
    expect(method).toContain('href="/work/public-ledger/evals/"');
    expect(method).toContain('href="/work/figure-proof/"');
    expect(method).toContain('href="/work/enforcement-gates/"');
    expect(method).toContain('This product uses the NVD API but is not endorsed or certified by the NVD.');
    const figure = readDist('work/figure-proof/index.html');
    expect(figure).toContain('href="/work/public-ledger/#run"');
    expect(figure).toContain('href="/work/public-ledger/evals/"');
  });

  it('keeps new routes, task set, fallback JSON and public Worker strings free of em-dash and banned phrases', () => {
    const files = [
      path.join(DIST, 'work/public-ledger/evals/index.html'),
      path.join(DIST, 'work/public-ledger/evals/method/index.html'),
      TASK_SET_PATH,
      LATEST_PATH,
      HISTORY_PATH,
      path.join(ROOT, 'workers/public-ledger-evals/src/index.ts'),
      path.join(ROOT, 'workers/public-ledger-evals/RUNBOOK.md'),
    ];
    for (const file of files) {
      const body = fs.readFileSync(file, 'utf8');
      expect(body, file).not.toContain('\u2014');
      const lower = body.toLowerCase();
      for (const phrase of BANNED) expect(lower, `${file} ${phrase}`).not.toContain(phrase);
    }
  });

  it('leaves public/_headers, /beyond/, /measured-light/ and the Resume pill unchanged in role', () => {
    const headers = fs.readFileSync(path.join(ROOT, 'public/_headers'), 'utf8');
    expect(headers).toContain("connect-src 'self'");
    expect(headers).not.toContain('/api/ledger');
    const work = readDist('work/index.html');
    expect(work).toContain('Résumé (PDF)');
    expect(work).toContain('href="/files/John-D-Williams-Resume.pdf"');
    expect(fs.existsSync(path.join(DIST, 'beyond/index.html'))).toBe(true);
    expect(fs.existsSync(path.join(DIST, 'measured-light/index.html'))).toBe(true);
  });
});
