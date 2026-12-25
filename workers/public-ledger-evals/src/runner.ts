import { canCall, applyCall, type CapState } from '../../../src/lib/public-ledger/evals/caps';
import { CHUNK_COUNT, EXTERNAL_SUBREQUEST_BUDGET, MAX_CALLS_PER_CHUNK } from '../../../src/lib/public-ledger/evals/chunk';
import { parseLoopDepth } from '../../../src/lib/public-ledger/evals/effort';
import { gradeTask, renderTaskPrompt } from '../../../src/lib/public-ledger/evals/grade';
import { sha256Hex } from '../../../src/lib/public-ledger/evals/hash';
import { runLoopRounds } from '../../../src/lib/public-ledger/evals/loop';
import { deriveRunStatus, killSwitchOn } from '../../../src/lib/public-ledger/evals/status';
import type { EvalTask, TaskSet } from '../../../src/lib/public-ledger/evals/types';
import { wilson95 } from '../../../src/lib/public-ledger/evals/wilson';
import type { Env, FetchLike, ProviderResult } from './env';
import { callAnthropic } from './providers/anthropic';
import { callGemini } from './providers/gemini';
import { callOpenai } from './providers/openai';
import { callXai } from './providers/xai';
import type { ItemRow, LedgerStore, ModelRow, RunRow } from './store';

export interface ProviderSlot {
  id: 'xai' | 'openai' | 'google-gemini' | 'anthropic';
  configured: boolean;
  model: string;
  call: (prompt: string) => Promise<ProviderResult>;
}

export interface NightlyResult {
  status: string;
  providerCalls: number;
  evalRunId: string | null;
}

function utcDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function configuredProviders(env: Env, fetchImpl: FetchLike, taskSet: TaskSet): ProviderSlot[] {
  const timeoutMs = num(env.PER_CALL_TIMEOUT_MS, 20000);
  const maxTokens = num(env.MAX_OUTPUT_TOKENS, 256);
  const system = taskSet.systemPrompt;
  return [
    {
      id: 'xai',
      configured: Boolean(env.XAI_API_KEY),
      model: env.MODEL_XAI || 'grok-4',
      call: (prompt) => callXai(fetchImpl, env.XAI_API_KEY || '', env.MODEL_XAI || 'grok-4', system, prompt, maxTokens, timeoutMs),
    },
    {
      id: 'openai',
      configured: Boolean(env.OPENAI_API_KEY),
      model: env.MODEL_OPENAI || 'gpt-4.1',
      call: (prompt) =>
        callOpenai(fetchImpl, env.OPENAI_API_KEY || '', env.MODEL_OPENAI || 'gpt-4.1', system, prompt, maxTokens, timeoutMs),
    },
    {
      id: 'google-gemini',
      configured: Boolean(env.GEMINI_API_KEY),
      model: env.MODEL_GEMINI || 'gemini-2.5-flash',
      call: (prompt) =>
        callGemini(
          fetchImpl,
          env.GEMINI_API_KEY || '',
          env.MODEL_GEMINI || 'gemini-2.5-flash',
          system,
          prompt,
          maxTokens,
          timeoutMs,
        ),
    },
    {
      id: 'anthropic',
      configured: Boolean(env.ANTHROPIC_API_KEY),
      model: env.MODEL_ANTHROPIC || 'claude-sonnet-4-5',
      call: (prompt) =>
        callAnthropic(
          fetchImpl,
          env.ANTHROPIC_API_KEY || '',
          env.MODEL_ANTHROPIC || 'claude-sonnet-4-5',
          system,
          prompt,
          maxTokens,
          timeoutMs,
        ),
    },
  ];
}

interface WorkItem {
  task: EvalTask;
  provider: ProviderSlot;
}

function workList(taskSet: TaskSet, providers: ProviderSlot[]): WorkItem[] {
  const live = providers.filter((p) => p.configured);
  const out: WorkItem[] = [];
  for (const task of taskSet.tasks) {
    for (const provider of live) out.push({ task, provider });
  }
  return out;
}

function chunkSlice(items: WorkItem[], chunkIndex: number): WorkItem[] {
  return items.filter((_, i) => i % CHUNK_COUNT === chunkIndex);
}

async function provenance(taskSet: TaskSet, taskSetSha256: string) {
  return {
    taskSetVersion: taskSet.taskSetVersion,
    taskSetSha256,
    snapshotRunId: taskSet.snapshotRunId,
    snapshotSha256: taskSet.snapshotSha256,
    promptSha256: await sha256Hex(taskSet.systemPrompt),
  };
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

async function finalize(store: LedgerStore, run: RunRow, providers: ProviderSlot[], taskCount: number): Promise<void> {
  const items = await store.listItems(run.eval_run_id);
  const models: ModelRow[] = [];
  let errors = 0;
  let timeouts = 0;
  let notRun = 0;
  for (const provider of providers) {
    const rows = items.filter((item) => item.provider === provider.id);
    if (!provider.configured) {
      models.push({
        eval_run_id: run.eval_run_id,
        provider: provider.id,
        model_id_requested: provider.model,
        model_id_resolved: null,
        status: 'not configured',
        items_run: 0,
        items_passed: 0,
        wilson_low: null,
        wilson_high: null,
        latency_ms_median: null,
        tokens_in: 0,
        tokens_out: 0,
      });
      continue;
    }
    const ran = rows.filter((item) => item.grade !== 'not_run');
    const passed = ran.filter((item) => item.grade === 'pass').length;
    const [low, high] = wilson95(passed, ran.length);
    errors += rows.filter((item) => item.miss_reason === 'provider').length;
    timeouts += rows.filter((item) => item.miss_reason === 'timeout').length;
    notRun += rows.filter((item) => item.grade === 'not_run').length;
    const resolved = ran.find((item) => item.model_id_resolved)?.model_id_resolved ?? null;
    models.push({
      eval_run_id: run.eval_run_id,
      provider: provider.id,
      model_id_requested: provider.model,
      model_id_resolved: resolved,
      status: rows.some((item) => item.grade === 'not_run' || item.miss_reason === 'provider' || item.miss_reason === 'timeout')
        ? 'partial'
        : 'ok',
      items_run: ran.length,
      items_passed: passed,
      wilson_low: ran.length ? low : null,
      wilson_high: ran.length ? high : null,
      latency_ms_median: median(ran.map((item) => item.latency_ms ?? 0)),
      tokens_in: ran.reduce((sum, item) => sum + (item.tokens_in ?? 0), 0),
      tokens_out: ran.reduce((sum, item) => sum + (item.tokens_out ?? 0), 0),
    });
  }
  await store.upsertModels(models);
  const chunks = await store.getChunks(run.night);
  const missingChunk = chunks.filter((c) => c.status === 'ok').length < CHUNK_COUNT;
  const expected = providers.filter((p) => p.configured).length * taskCount;
  if (items.length < expected) notRun += expected - items.length;
  const status = deriveRunStatus({
    killSwitchOff: false,
    providerErrors: errors,
    timeouts,
    capStop: items.some((item) => item.miss_reason === 'cap'),
    missingChunk,
    itemsNotRun: notRun,
    started: true,
    finished: true,
  });
  await store.upsertRun({
    ...run,
    finished_at: new Date().toISOString(),
    status,
  });
}

export async function runNightly(
  env: Env,
  store: LedgerStore,
  taskSet: TaskSet,
  taskSetSha256: string,
  now = new Date(),
  fetchImpl: FetchLike = fetch,
): Promise<NightlyResult> {
  const night = utcDate(now);
  const evalRunId = `EVAL-${night.replace(/-/g, '')}`;
  const meta = await provenance(taskSet, taskSetSha256);
  const control = await store.getControl('evals_enabled');
  const providers = configuredProviders(env, fetchImpl, taskSet);

  if (!killSwitchOn(env.EVALS_ENABLED, control)) {
    await store.upsertRun({
      eval_run_id: evalRunId,
      night,
      started_at: now.toISOString(),
      finished_at: now.toISOString(),
      status: 'skipped',
      task_set_version: meta.taskSetVersion,
      task_set_sha256: meta.taskSetSha256,
      snapshot_run_id: meta.snapshotRunId,
      snapshot_sha256: meta.snapshotSha256,
      prompt_sha256: meta.promptSha256,
      notes: 'Kill switch off. No provider calls.',
    });
    return { status: 'skipped', providerCalls: 0, evalRunId };
  }

  let run = await store.getRunByNight(night);
  if (!run) {
    run = {
      eval_run_id: evalRunId,
      night,
      started_at: now.toISOString(),
      finished_at: null,
      status: 'partial',
      ...{
        task_set_version: meta.taskSetVersion,
        task_set_sha256: meta.taskSetSha256,
        snapshot_run_id: meta.snapshotRunId,
        snapshot_sha256: meta.snapshotSha256,
        prompt_sha256: meta.promptSha256,
      },
      notes: null,
    };
    await store.upsertRun(run);
  }

  const chunks = await store.getChunks(night);
  let chunkIndex = 0;
  while (chunkIndex < CHUNK_COUNT && chunks.some((c) => c.chunk_index === chunkIndex && c.status === 'ok')) {
    chunkIndex += 1;
  }
  if (chunkIndex >= CHUNK_COUNT) {
    return { status: run.status, providerCalls: 0, evalRunId };
  }

  await store.upsertChunk({
    night,
    chunk_index: chunkIndex,
    status: 'running',
    started_at: now.toISOString(),
    finished_at: null,
  });

  const work = chunkSlice(workList(taskSet, providers), chunkIndex);
  const loopsRequested = parseLoopDepth(env.LOOP_DEPTH, 1);
  const usage = await store.getUsage(night);
  let caps: CapState = {
    requests: usage.requests,
    tokens: usage.tokens,
    requestCap: num(env.DAILY_REQUEST_CAP, 200),
    tokenCap: num(env.DAILY_TOKEN_CAP, 200000),
  };
  const rows: ItemRow[] = [];
  let providerCalls = 0;
  let subrequests = 0;
  let capStop = false;

  for (const item of work) {
    if (rows.length >= MAX_CALLS_PER_CHUNK || subrequests >= EXTERNAL_SUBREQUEST_BUDGET) break;
    if (!canCall(caps)) {
      capStop = true;
      rows.push({
        eval_run_id: evalRunId,
        task_id: item.task.id,
        family: item.task.family,
        provider: item.provider.id,
        answer_raw: null,
        parsed_answer: null,
        citations: null,
        grade: 'not_run',
        miss_reason: 'cap',
        grader_id: item.task.key.graderId,
        latency_ms: null,
        tokens_in: 0,
        tokens_out: 0,
        response_sha256: null,
        model_id_requested: item.provider.model,
        model_id_resolved: null,
        loops_requested: loopsRequested,
        loops_executed: 0,
        converged_at_round: null,
        wall_clock_s: null,
        critical_path_s: null,
      });
      continue;
    }
    const prompt = renderTaskPrompt(item.task);
    const result = await runLoopRounds(loopsRequested, prompt, async (roundPrompt) => {
      const round = await item.provider.call(roundPrompt);
      providerCalls += 1;
      subrequests += 1;
      caps = applyCall(caps, round.tokensIn + round.tokensOut);
      return round;
    });
    if (!result.ok) {
      rows.push({
        eval_run_id: evalRunId,
        task_id: item.task.id,
        family: item.task.family,
        provider: item.provider.id,
        answer_raw: result.raw,
        parsed_answer: null,
        citations: null,
        grade: 'miss',
        miss_reason: result.error === 'timeout' ? 'timeout' : 'provider',
        grader_id: item.task.key.graderId,
        latency_ms: result.latencyMs,
        tokens_in: result.tokensIn,
        tokens_out: result.tokensOut,
        response_sha256: result.raw ? await sha256Hex(result.raw) : null,
        model_id_requested: item.provider.model,
        model_id_resolved: result.resolvedModel,
        loops_requested: result.loopsRequested,
        loops_executed: result.loopsExecuted,
        converged_at_round: result.convergedAtRound,
        wall_clock_s: result.wallClockS,
        critical_path_s: result.criticalPathS,
      });
      continue;
    }
    const graded = gradeTask(item.task, result.raw);
    rows.push({
      eval_run_id: evalRunId,
      task_id: item.task.id,
      family: item.task.family,
      provider: item.provider.id,
      answer_raw: result.raw,
      parsed_answer: graded.parsed?.answer ?? null,
      citations: graded.parsed ? JSON.stringify(graded.parsed.citations) : null,
      grade: graded.grade,
      miss_reason: graded.missReason,
      grader_id: graded.graderId,
      latency_ms: result.latencyMs,
      tokens_in: result.tokensIn,
      tokens_out: result.tokensOut,
      response_sha256: await sha256Hex(result.raw),
      model_id_requested: item.provider.model,
      model_id_resolved: result.resolvedModel,
      loops_requested: result.loopsRequested,
      loops_executed: result.loopsExecuted,
      converged_at_round: result.convergedAtRound,
      wall_clock_s: result.wallClockS,
      critical_path_s: result.criticalPathS,
    });
  }

  if (capStop) {
    const done = new Set(rows.map((r) => `${r.task_id}:${r.provider}`));
    for (const item of work) {
      const key = `${item.task.id}:${item.provider.id}`;
      if (done.has(key)) continue;
      rows.push({
        eval_run_id: evalRunId,
        task_id: item.task.id,
        family: item.task.family,
        provider: item.provider.id,
        answer_raw: null,
        parsed_answer: null,
        citations: null,
        grade: 'not_run',
        miss_reason: 'cap',
        grader_id: item.task.key.graderId,
        latency_ms: null,
        tokens_in: 0,
        tokens_out: 0,
        response_sha256: null,
        model_id_requested: item.provider.model,
        model_id_resolved: null,
        loops_requested: loopsRequested,
        loops_executed: 0,
        converged_at_round: null,
        wall_clock_s: null,
        critical_path_s: null,
      });
    }
  }

  await store.insertItems(rows);
  await store.setUsage(night, caps.requests, caps.tokens);
  await store.upsertChunk({
    night,
    chunk_index: chunkIndex,
    status: capStop ? 'partial' : 'ok',
    started_at: now.toISOString(),
    finished_at: new Date().toISOString(),
  });

  const after = await store.getChunks(night);
  const finishedChunks = after.filter((c) => c.status === 'ok' || c.status === 'partial').length;
  if (finishedChunks >= CHUNK_COUNT || capStop) {
    const latest = (await store.getRun(evalRunId)) || run;
    await finalize(store, latest, providers, taskSet.tasks.length);
  }

  const done = await store.getRun(evalRunId);
  return { status: done?.status || 'partial', providerCalls, evalRunId };
}
