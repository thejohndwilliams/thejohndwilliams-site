-- Public Ledger evals, D1 schema v2.
-- Adds loop-depth fields. Apply by hand after 0001_init.sql. This file does not create the database.

ALTER TABLE eval_items ADD COLUMN loops_requested INTEGER NOT NULL DEFAULT 1;
ALTER TABLE eval_items ADD COLUMN loops_executed INTEGER NOT NULL DEFAULT 1;
ALTER TABLE eval_items ADD COLUMN converged_at_round INTEGER;
ALTER TABLE eval_items ADD COLUMN wall_clock_s REAL;
ALTER TABLE eval_items ADD COLUMN critical_path_s REAL;

CREATE TABLE IF NOT EXISTS eval_effort (
  eval_run_id TEXT NOT NULL,
  loops_requested INTEGER NOT NULL,
  loops_executed REAL,
  converged_at_round REAL,
  early_exit_rate REAL,
  wall_clock_s REAL,
  critical_path_s REAL,
  speedup_factor REAL,
  quality_score REAL,
  pass_rate REAL,
  quality_gain REAL,
  items INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (eval_run_id, loops_requested)
);

CREATE INDEX IF NOT EXISTS idx_eval_effort_run ON eval_effort (eval_run_id);
