export interface D1Prepared {
  bind(...values: unknown[]): D1Prepared;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare(sql: string): D1Prepared;
  batch(statements: D1Prepared[]): Promise<unknown>;
}

export interface Env {
  LEDGER_DB?: D1DatabaseLike;
  EVALS_ENABLED?: string;
  DAILY_REQUEST_CAP?: string;
  DAILY_TOKEN_CAP?: string;
  MAX_OUTPUT_TOKENS?: string;
  PER_CALL_TIMEOUT_MS?: string;
  MODEL_XAI?: string;
  MODEL_OPENAI?: string;
  MODEL_GEMINI?: string;
  MODEL_ANTHROPIC?: string;
  LOOP_DEPTH?: string;
  XAI_API_KEY?: string;
  OPENAI_API_KEY?: string;
  GEMINI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  FALLBACK_LATEST?: string;
  FALLBACK_HISTORY?: string;
}

export interface ProviderResult {
  ok: boolean;
  status: number;
  raw: string;
  resolvedModel: string | null;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  error?: 'timeout' | 'provider' | 'not_configured';
}

export type FetchLike = typeof fetch;
