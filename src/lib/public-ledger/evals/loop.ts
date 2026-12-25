import { parseContract } from './parse';
import { normalizeCve, normalizeText, setsEqual } from './parse';
import type { LoopDepth } from './types';
import { parseLoopDepth } from './effort';

export interface LoopRoundResult {
  ok: boolean;
  raw: string;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  resolvedModel: string | null;
  error?: 'timeout' | 'provider' | 'not_configured';
}

export interface LoopRunResult {
  loopsRequested: LoopDepth;
  loopsExecuted: number;
  convergedAtRound: number | null;
  wallClockS: number;
  criticalPathS: number;
  raw: string;
  ok: boolean;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  resolvedModel: string | null;
  error?: 'timeout' | 'provider' | 'not_configured';
}

export function contractsConverged(previousRaw: string, nextRaw: string): boolean {
  const previous = parseContract(previousRaw);
  const next = parseContract(nextRaw);
  if (!previous.ok || !next.ok) return false;
  if (previous.value.abstain !== next.value.abstain) return false;
  if (normalizeText(previous.value.answer) !== normalizeText(next.value.answer)) return false;
  return setsEqual(previous.value.citations.map(normalizeCve), next.value.citations.map(normalizeCve));
}

export function revisePrompt(basePrompt: string, round: number, loopsRequested: LoopDepth, previousRaw: string): string {
  if (round <= 1) return basePrompt;
  return `${basePrompt}\nRound ${round} of ${loopsRequested}. Previous reply: ${previousRaw}\nRe-read the records. Reply with one JSON object only. If the previous reply still holds, repeat it.`;
}

export async function runLoopRounds(
  loopsRequested: LoopDepth,
  basePrompt: string,
  call: (prompt: string) => Promise<LoopRoundResult>,
): Promise<LoopRunResult> {
  const depth = parseLoopDepth(String(loopsRequested), 1);
  let previousRaw = '';
  let last: LoopRoundResult | null = null;
  let tokensIn = 0;
  let tokensOut = 0;
  let latencyMs = 0;
  let executed = 0;
  let convergedAtRound: number | null = null;

  for (let round = 1; round <= depth; round += 1) {
    const prompt = revisePrompt(basePrompt, round, depth, previousRaw);
    const result = await call(prompt);
    executed += 1;
    tokensIn += result.tokensIn;
    tokensOut += result.tokensOut;
    latencyMs += result.latencyMs;
    last = result;
    if (!result.ok) {
      const wall = latencyMs / 1000;
      return {
        loopsRequested: depth,
        loopsExecuted: executed,
        convergedAtRound: null,
        wallClockS: wall,
        criticalPathS: wall,
        raw: result.raw,
        ok: false,
        tokensIn,
        tokensOut,
        latencyMs,
        resolvedModel: result.resolvedModel,
        error: result.error,
      };
    }
    if (round > 1 && contractsConverged(previousRaw, result.raw)) {
      convergedAtRound = round;
      previousRaw = result.raw;
      break;
    }
    previousRaw = result.raw;
    if (round === 1 && depth === 1) convergedAtRound = 1;
  }

  const wall = latencyMs / 1000;
  return {
    loopsRequested: depth,
    loopsExecuted: executed,
    convergedAtRound,
    wallClockS: wall,
    criticalPathS: wall,
    raw: last?.raw ?? '',
    ok: Boolean(last?.ok),
    tokensIn,
    tokensOut,
    latencyMs,
    resolvedModel: last?.resolvedModel ?? null,
  };
}
