import type { FetchLike, ProviderResult } from '../env';

export async function postJson(
  fetchImpl: FetchLike,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
): Promise<{ status: number; text: string; timedOut: boolean; latencyMs: number }> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    return { status: response.status, text, timedOut: false, latencyMs: Date.now() - started };
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'AbortError';
    return { status: 0, text: '', timedOut, latencyMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

export function shouldRetry(status: number): boolean {
  return status === 429 || status >= 500;
}

export function fail(latencyMs: number, error: ProviderResult['error'], status = 0): ProviderResult {
  return {
    ok: false,
    status,
    raw: '',
    resolvedModel: null,
    tokensIn: 0,
    tokensOut: 0,
    latencyMs,
    error,
  };
}
