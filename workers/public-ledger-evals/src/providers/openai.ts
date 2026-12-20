import type { FetchLike, ProviderResult } from '../env';
import { fail, postJson, shouldRetry } from './http';

export async function callOpenai(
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
    temperature: 0,
    max_tokens: maxTokens,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };
  const headers = { authorization: `Bearer ${apiKey}` };
  let last = await postJson(fetchImpl, 'https://api.openai.com/v1/chat/completions', headers, payload, timeoutMs);
  if (!last.timedOut && shouldRetry(last.status)) {
    last = await postJson(fetchImpl, 'https://api.openai.com/v1/chat/completions', headers, payload, timeoutMs);
  }
  if (last.timedOut) return fail(last.latencyMs, 'timeout');
  if (last.status < 200 || last.status >= 300) return fail(last.latencyMs, 'provider', last.status);
  try {
    const json = JSON.parse(last.text) as {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      ok: true,
      status: last.status,
      raw: json.choices?.[0]?.message?.content ?? '',
      resolvedModel: json.model ?? null,
      tokensIn: json.usage?.prompt_tokens ?? 0,
      tokensOut: json.usage?.completion_tokens ?? 0,
      latencyMs: last.latencyMs,
    };
  } catch {
    return fail(last.latencyMs, 'provider', last.status);
  }
}
