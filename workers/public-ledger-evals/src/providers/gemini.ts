import type { FetchLike, ProviderResult } from '../env';
import { fail, postJson, shouldRetry } from './http';

export async function callGemini(
  fetchImpl: FetchLike,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number,
  timeoutMs: number,
): Promise<ProviderResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const payload = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: { temperature: 0, maxOutputTokens: maxTokens },
  };
  const headers = { 'x-goog-api-key': apiKey };
  let last = await postJson(fetchImpl, url, headers, payload, timeoutMs);
  if (!last.timedOut && shouldRetry(last.status)) {
    last = await postJson(fetchImpl, url, headers, payload, timeoutMs);
  }
  if (last.timedOut) return fail(last.latencyMs, 'timeout');
  if (last.status < 200 || last.status >= 300) return fail(last.latencyMs, 'provider', last.status);
  try {
    const json = JSON.parse(last.text) as {
      modelVersion?: string;
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    return {
      ok: true,
      status: last.status,
      raw: json.candidates?.[0]?.content?.parts?.[0]?.text ?? '',
      resolvedModel: json.modelVersion ?? model,
      tokensIn: json.usageMetadata?.promptTokenCount ?? 0,
      tokensOut: json.usageMetadata?.candidatesTokenCount ?? 0,
      latencyMs: last.latencyMs,
    };
  } catch {
    return fail(last.latencyMs, 'provider', last.status);
  }
}
