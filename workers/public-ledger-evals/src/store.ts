import type { D1DatabaseLike } from './env';

export interface RunRow {
  eval_run_id: string;
  night: string;
  started_at: string | null;
  finished_at: string | null;
  status: string;
  task_set_version: string;
  task_set_sha256: string;
  snapshot_run_id: string;
  snapshot_sha256: string;
  prompt_sha256: string;
  notes: string | null;
}

export interface ItemRow {
  eval_run_id: string;
  task_id: string;
  family: string;
  provider: string;
  answer_raw: string | null;
  parsed_answer: string | null;
  citations: string | null;
  grade: string;
  miss_reason: string | null;
  grader_id: string | null;
  latency_ms: number | null;
  tokens_in: number | null;
  tokens_out: number | null;
  response_sha256: string | null;
  model_id_requested: string | null;
  model_id_resolved: string | null;
  loops_requested?: number;
  loops_executed?: number;
  converged_at_round?: number | null;
  wall_clock_s?: number | null;
  critical_path_s?: number | null;
}

export interface ModelRow {
  eval_run_id: string;
  provider: string;
  model_id_requested: string;
  model_id_resolved: string | null;
  status: string;
  items_run: number;
  items_passed: number;
  wilson_low: number | null;
  wilson_high: number | null;
  latency_ms_median: number | null;
  tokens_in: number;
  tokens_out: number;
}

export interface ChunkRow {
  night: string;
  chunk_index: number;
  status: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface LedgerStore {
  getControl(key: string): Promise<string | null>;
  getUsage(utcDate: string): Promise<{ requests: number; tokens: number }>;
  setUsage(utcDate: string, requests: number, tokens: number): Promise<void>;
  getRunByNight(night: string): Promise<RunRow | null>;
  getRun(id: string): Promise<RunRow | null>;
  listRuns(): Promise<RunRow[]>;
  upsertRun(row: RunRow): Promise<void>;
  getChunks(night: string): Promise<ChunkRow[]>;
  upsertChunk(row: ChunkRow): Promise<void>;
  insertItems(rows: ItemRow[]): Promise<void>;
  listItems(evalRunId: string): Promise<ItemRow[]>;
  upsertModels(rows: ModelRow[]): Promise<void>;
  listModels(evalRunId: string): Promise<ModelRow[]>;
}

export class MemoryStore implements LedgerStore {
  control = new Map<string, string>([['evals_enabled', '0']]);
  usage = new Map<string, { requests: number; tokens: number }>();
  runs = new Map<string, RunRow>();
  chunks = new Map<string, ChunkRow>();
  items: ItemRow[] = [];
  models: ModelRow[] = [];

  async getControl(key: string) {
    return this.control.get(key) ?? null;
  }
  async getUsage(utcDate: string) {
    return this.usage.get(utcDate) ?? { requests: 0, tokens: 0 };
  }
  async setUsage(utcDate: string, requests: number, tokens: number) {
    this.usage.set(utcDate, { requests, tokens });
  }
  async getRunByNight(night: string) {
    return [...this.runs.values()].find((r) => r.night === night) ?? null;
  }
  async getRun(id: string) {
    return this.runs.get(id) ?? null;
  }
  async listRuns() {
    return [...this.runs.values()].sort((a, b) => a.night.localeCompare(b.night));
  }
  async upsertRun(row: RunRow) {
    this.runs.set(row.eval_run_id, row);
  }
  async getChunks(night: string) {
    return [...this.chunks.values()].filter((c) => c.night === night).sort((a, b) => a.chunk_index - b.chunk_index);
  }
  async upsertChunk(row: ChunkRow) {
    this.chunks.set(`${row.night}:${row.chunk_index}`, row);
  }
  async insertItems(rows: ItemRow[]) {
    for (const row of rows) {
      this.items = this.items.filter(
        (item) => !(item.eval_run_id === row.eval_run_id && item.task_id === row.task_id && item.provider === row.provider),
      );
      this.items.push(row);
    }
  }
  async listItems(evalRunId: string) {
    return this.items.filter((item) => item.eval_run_id === evalRunId);
  }
  async upsertModels(rows: ModelRow[]) {
    for (const row of rows) {
      this.models = this.models.filter((m) => !(m.eval_run_id === row.eval_run_id && m.provider === row.provider));
      this.models.push(row);
    }
  }
  async listModels(evalRunId: string) {
    return this.models.filter((m) => m.eval_run_id === evalRunId);
  }
}

export class D1Store implements LedgerStore {
  constructor(private db: D1DatabaseLike) {}

  async getControl(key: string) {
    const row = await this.db.prepare('SELECT value FROM control WHERE key = ?').bind(key).first<{ value: string }>();
    return row?.value ?? null;
  }
  async getUsage(utcDate: string) {
    const row = await this.db
      .prepare('SELECT requests, tokens FROM usage_daily WHERE utc_date = ?')
      .bind(utcDate)
      .first<{ requests: number; tokens: number }>();
    return row ?? { requests: 0, tokens: 0 };
  }
  async setUsage(utcDate: string, requests: number, tokens: number) {
    await this.db
      .prepare(
        'INSERT INTO usage_daily (utc_date, requests, tokens) VALUES (?, ?, ?) ON CONFLICT(utc_date) DO UPDATE SET requests = excluded.requests, tokens = excluded.tokens',
      )
      .bind(utcDate, requests, tokens)
      .run();
  }
  async getRunByNight(night: string) {
    return this.db.prepare('SELECT * FROM eval_runs WHERE night = ?').bind(night).first<RunRow>();
  }
  async getRun(id: string) {
    return this.db.prepare('SELECT * FROM eval_runs WHERE eval_run_id = ?').bind(id).first<RunRow>();
  }
  async listRuns() {
    const out = await this.db.prepare('SELECT * FROM eval_runs ORDER BY night ASC').all<RunRow>();
    return out.results;
  }
  async upsertRun(row: RunRow) {
    await this.db
      .prepare(
        `INSERT INTO eval_runs (eval_run_id, night, started_at, finished_at, status, task_set_version, task_set_sha256, snapshot_run_id, snapshot_sha256, prompt_sha256, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(eval_run_id) DO UPDATE SET started_at = excluded.started_at, finished_at = excluded.finished_at, status = excluded.status, notes = excluded.notes`,
      )
      .bind(
        row.eval_run_id,
        row.night,
        row.started_at,
        row.finished_at,
        row.status,
        row.task_set_version,
        row.task_set_sha256,
        row.snapshot_run_id,
        row.snapshot_sha256,
        row.prompt_sha256,
        row.notes,
      )
      .run();
  }
  async getChunks(night: string) {
    const out = await this.db.prepare('SELECT * FROM eval_chunks WHERE night = ? ORDER BY chunk_index').bind(night).all<ChunkRow>();
    return out.results;
  }
  async upsertChunk(row: ChunkRow) {
    await this.db
      .prepare(
        `INSERT INTO eval_chunks (night, chunk_index, status, started_at, finished_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(night, chunk_index) DO UPDATE SET status = excluded.status, started_at = excluded.started_at, finished_at = excluded.finished_at`,
      )
      .bind(row.night, row.chunk_index, row.status, row.started_at, row.finished_at)
      .run();
  }
  async insertItems(rows: ItemRow[]) {
    if (rows.length === 0) return;
    const stmts = rows.map((row) =>
      this.db
        .prepare(
          `INSERT INTO eval_items (eval_run_id, task_id, family, provider, answer_raw, parsed_answer, citations, grade, miss_reason, grader_id, latency_ms, tokens_in, tokens_out, response_sha256, model_id_requested, model_id_resolved, loops_requested, loops_executed, converged_at_round, wall_clock_s, critical_path_s)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(eval_run_id, task_id, provider) DO UPDATE SET answer_raw = excluded.answer_raw, parsed_answer = excluded.parsed_answer, citations = excluded.citations, grade = excluded.grade, miss_reason = excluded.miss_reason, grader_id = excluded.grader_id, latency_ms = excluded.latency_ms, tokens_in = excluded.tokens_in, tokens_out = excluded.tokens_out, response_sha256 = excluded.response_sha256, model_id_requested = excluded.model_id_requested, model_id_resolved = excluded.model_id_resolved, loops_requested = excluded.loops_requested, loops_executed = excluded.loops_executed, converged_at_round = excluded.converged_at_round, wall_clock_s = excluded.wall_clock_s, critical_path_s = excluded.critical_path_s`,
        )
        .bind(
          row.eval_run_id,
          row.task_id,
          row.family,
          row.provider,
          row.answer_raw,
          row.parsed_answer,
          row.citations,
          row.grade,
          row.miss_reason,
          row.grader_id,
          row.latency_ms,
          row.tokens_in,
          row.tokens_out,
          row.response_sha256,
          row.model_id_requested,
          row.model_id_resolved,
          row.loops_requested ?? 1,
          row.loops_executed ?? 1,
          row.converged_at_round ?? null,
          row.wall_clock_s ?? null,
          row.critical_path_s ?? null,
        ),
    );
    await this.db.batch(stmts);
  }
  async listItems(evalRunId: string) {
    const out = await this.db.prepare('SELECT * FROM eval_items WHERE eval_run_id = ?').bind(evalRunId).all<ItemRow>();
    return out.results;
  }
  async upsertModels(rows: ModelRow[]) {
    if (rows.length === 0) return;
    const stmts = rows.map((row) =>
      this.db
        .prepare(
          `INSERT INTO eval_models (eval_run_id, provider, model_id_requested, model_id_resolved, status, items_run, items_passed, wilson_low, wilson_high, latency_ms_median, tokens_in, tokens_out)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(eval_run_id, provider) DO UPDATE SET model_id_resolved = excluded.model_id_resolved, status = excluded.status, items_run = excluded.items_run, items_passed = excluded.items_passed, wilson_low = excluded.wilson_low, wilson_high = excluded.wilson_high, latency_ms_median = excluded.latency_ms_median, tokens_in = excluded.tokens_in, tokens_out = excluded.tokens_out`,
        )
        .bind(
          row.eval_run_id,
          row.provider,
          row.model_id_requested,
          row.model_id_resolved,
          row.status,
          row.items_run,
          row.items_passed,
          row.wilson_low,
          row.wilson_high,
          row.latency_ms_median,
          row.tokens_in,
          row.tokens_out,
        ),
    );
    await this.db.batch(stmts);
  }
  async listModels(evalRunId: string) {
    const out = await this.db.prepare('SELECT * FROM eval_models WHERE eval_run_id = ?').bind(evalRunId).all<ModelRow>();
    return out.results;
  }
}
