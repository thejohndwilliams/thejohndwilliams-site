import latestFallback from '../../../public/data/public-ledger/evals/latest.json';
import historyFallback from '../../../public/data/public-ledger/evals/history.json';
import effortFallback from '../../../public/data/public-ledger/evals/effort-curves.json';
import taskSetJson from '../../../src/data/public-ledger/evals/task-set-v1.json';
import corpusJson from '../../../src/data/public-ledger/evals/corpus-engineering-v1.json';
import type { EngineeringCorpus, HistoryExport, LatestExport, TaskSet } from '../../../src/lib/public-ledger/evals/types';
import type { Env } from './env';
import { buildHistory, buildLatest } from './export';
import { runNightly } from './runner';
import { D1Store, type LedgerStore } from './store';

const TASK_SET = taskSetJson as TaskSet;
const CORPUS = corpusJson as EngineeringCorpus;
const FALLBACK_LATEST = latestFallback as LatestExport;
const FALLBACK_HISTORY = historyFallback as HistoryExport;
const FALLBACK_CURVES = effortFallback;

const QUESTIONS = Object.fromEntries(TASK_SET.tasks.map((task) => [task.id, task.question]));
const KEYS = Object.fromEntries(TASK_SET.tasks.map((task) => [task.id, task.key.answer]));

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=300',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
};

function json(body: unknown, status = 200, head = false): Response {
  return new Response(head ? null : JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function storeFrom(env: Env): LedgerStore | null {
  if (!env.LEDGER_DB) return null;
  return new D1Store(env.LEDGER_DB);
}

export async function handleFetch(request: Request, env: Env): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return json({ error: 'method not allowed' }, 405, method === 'HEAD');
  }
  const head = method === 'HEAD';
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const store = storeFrom(env);

  if (path === '/api/ledger/evals/latest.json') {
    const body = await buildLatest(store, FALLBACK_LATEST, QUESTIONS, KEYS);
    return json(body, 200, head);
  }
  if (path === '/api/ledger/evals/history.json') {
    const body = await buildHistory(store, FALLBACK_HISTORY);
    return json(body, 200, head);
  }
  if (path === '/api/ledger/evals/task-set.json') {
    return json(
      {
        ...TASK_SET,
        keysPublic: true,
        keysNote: TASK_SET.keysNote,
      },
      200,
      head,
    );
  }
  if (path === '/api/ledger/evals/effort-curves.json') {
    const latest = await buildLatest(store, FALLBACK_LATEST, QUESTIONS, KEYS);
    if (latest.source === 'live' && latest.effortCurves.length) {
      return json(
        {
          schemaVersion: latest.schemaVersion,
          source: latest.effortCurveSource,
          status: latest.status,
          label: latest.effortCurveLabel,
          curves: latest.effortCurves,
        },
        200,
        head,
      );
    }
    return json(FALLBACK_CURVES, 200, head);
  }
  if (path === '/api/ledger/evals/corpus.json') {
    return json(CORPUS, 200, head);
  }
  const runMatch = path.match(/^\/api\/ledger\/evals\/runs\/([A-Za-z0-9._-]+)\.json$/);
  if (runMatch) {
    if (!store) return json({ ...FALLBACK_LATEST, evalRunId: runMatch[1] }, 200, head);
    try {
      const run = await store.getRun(runMatch[1]);
      if (!run) return json({ ...FALLBACK_LATEST, evalRunId: runMatch[1] }, 200, head);
      const models = await store.listModels(run.eval_run_id);
      const items = await store.listItems(run.eval_run_id);
      const latest = await buildLatest(store, FALLBACK_LATEST, QUESTIONS, KEYS);
      return json({ ...latest, evalRunId: run.eval_run_id, items, models }, 200, head);
    } catch {
      return json(FALLBACK_LATEST, 200, head);
    }
  }
  return json({ error: 'not found' }, 404, head);
}

export async function handleScheduled(env: Env): Promise<void> {
  const store = storeFrom(env);
  if (!store) return;
  await runNightly(env, store, TASK_SET, FALLBACK_LATEST.taskSetSha256);
}

export default {
  fetch(request: Request, env: Env) {
    return handleFetch(request, env);
  },
  scheduled(_event: unknown, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    ctx.waitUntil(handleScheduled(env));
  },
};
