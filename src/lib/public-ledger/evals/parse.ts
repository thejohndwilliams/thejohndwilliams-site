import type { ModelContract } from './types';

const CVE_ID = /^CVE-\d{4}-\d{4,}$/i;

export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeCve(value: string): string {
  return value.trim().toUpperCase();
}

export function splitSet(value: string): string[] {
  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return uniqueSorted(parsed.map((item) => String(item)));
      }
    } catch {
      // Fall through to delimiter split.
    }
  }
  return uniqueSorted(
    trimmed
      .split(/[,;|]/)
      .map((part) => part.trim())
      .filter(Boolean),
  );
}

export function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function parseContract(raw: string): { ok: true; value: ModelContract } | { ok: false } {
  const text = raw.trim();
  if (!text.startsWith('{') || !text.endsWith('}')) return { ok: false };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false };
  const obj = parsed as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  if (keys.join(',') !== 'abstain,answer,citations') return { ok: false };
  if (typeof obj.answer !== 'string') return { ok: false };
  if (typeof obj.abstain !== 'boolean') return { ok: false };
  if (!Array.isArray(obj.citations)) return { ok: false };
  const citations: string[] = [];
  for (const item of obj.citations) {
    if (typeof item !== 'string' || !CVE_ID.test(item.trim())) return { ok: false };
    citations.push(normalizeCve(item));
  }
  return {
    ok: true,
    value: {
      answer: obj.answer,
      citations: uniqueSorted(citations),
      abstain: obj.abstain,
    },
  };
}

export function setsEqual(a: string[], b: string[]): boolean {
  const left = uniqueSorted(a.map((v) => v.toLowerCase()));
  const right = uniqueSorted(b.map((v) => v.toLowerCase()));
  if (left.length !== right.length) return false;
  return left.every((value, i) => value === right[i]);
}
