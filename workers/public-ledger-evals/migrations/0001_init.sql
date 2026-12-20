-- Public Ledger evals, D1 schema v1.
-- Apply by hand after the database exists. This file does not create the database.

CREATE TABLE IF NOT EXISTS eval_runs (
  eval_run_id TEXT PRIMARY KEY,
  night TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  status TEXT NOT NULL,
  task_set_version TEXT NOT NULL,
  task_set_sha256 TEXT NOT NULL,
  snapshot_run_id TEXT NOT NULL,
  snapshot_sha256 TEXT NOT NULL,
  prompt_sha256 TEXT NOT NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS eval_models (
  eval_run_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  model_id_requested TEXT NOT NULL,
  model_id_resolved TEXT,
  status TEXT NOT NULL,
  items_run INTEGER NOT NULL DEFAULT 0,
  items_passed INTEGER NOT NULL DEFAULT 0,
  wilson_low REAL,
  wilson_high REAL,
  latency_ms_median INTEGER,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (eval_run_id, provider)
);

CREATE TABLE IF NOT EXISTS eval_items (
  eval_run_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  family TEXT NOT NULL,
  provider TEXT NOT NULL,
  answer_raw TEXT,
  parsed_answer TEXT,
  citations TEXT,
  grade TEXT NOT NULL,
  miss_reason TEXT,
  grader_id TEXT,
  latency_ms INTEGER,
  tokens_in INTEGER,
  tokens_out INTEGER,
  response_sha256 TEXT,
  model_id_requested TEXT,
  model_id_resolved TEXT,
  PRIMARY KEY (eval_run_id, task_id, provider)
);

CREATE TABLE IF NOT EXISTS eval_chunks (
  night TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  PRIMARY KEY (night, chunk_index)
);

CREATE TABLE IF NOT EXISTS usage_daily (
  utc_date TEXT PRIMARY KEY,
  requests INTEGER NOT NULL DEFAULT 0,
  tokens INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS control (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_eval_runs_night ON eval_runs (night);
CREATE INDEX IF NOT EXISTS idx_eval_items_run ON eval_items (eval_run_id);
CREATE INDEX IF NOT EXISTS idx_eval_items_task ON eval_items (task_id);
CREATE INDEX IF NOT EXISTS idx_eval_models_run ON eval_models (eval_run_id);

INSERT OR IGNORE INTO control (key, value) VALUES ('evals_enabled', '0');
