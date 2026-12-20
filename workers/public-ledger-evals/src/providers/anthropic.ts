import type { FetchLike, ProviderResult } from '../env';
import { fail, postJson, shouldRetry } from './http';

export async function callAnthropic(
  fetchImpl: FetchLike,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number,
  timeoutMs: number,
): Promise<ProviderResult> {
  const payload = {
    model,
    max_tokens: maxTokens,
    temperature: 0,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  };
  const headers = {
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  };
  let last = await postJson(fetchImpl, 'https://api.anthropic.com/v1/messages', headers, payload, timeoutMs);
  if (!last.timedOut && shouldRetry(last.status)) {
    last = await postJson(fetchImpl, 'https://api.anthropic.com/v1/messages', headers, payload, timeoutMs);
  }
  if (last.timedOut) return fail(last.latencyMs, 'timeout');
  if (last.status < 200 || last.status >= 300) return fail(last.latencyMs, 'provider', last.status);
  try {
    const json = JSON.parse(last.text) as {
      model?: string;
      content?: Array<{ text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    return {
      ok: true,
      status: last.status,
      raw: json.content?.[0]?.text ?? '',
      resolvedModel: json.model ?? null,
      tokensIn: json.usage?.input_tokens ?? 0,
      tokensOut: json.usage?.output_tokens ?? 0,
      latencyMs: last.latencyMs,
    };
  } catch {
    return fail(last.latencyMs, 'provider', last.status);
  }
}
