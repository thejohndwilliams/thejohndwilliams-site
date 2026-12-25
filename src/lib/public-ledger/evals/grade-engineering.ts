import { normalizeText } from './parse';
import type { EngineeringTask } from './types';

export function gradeEngineeringTask(task: EngineeringTask, raw: string): { grade: 'pass' | 'miss'; answer: string } {
  const trimmed = raw.trim();
  let answer = trimmed;
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { answer?: unknown };
      if (typeof parsed.answer === 'string') answer = parsed.answer;
    } catch {
      return { grade: 'miss', answer: trimmed };
    }
  }
  const grade = normalizeText(answer) === normalizeText(task.key.answer) ? 'pass' : 'miss';
  return { grade, answer };
}
