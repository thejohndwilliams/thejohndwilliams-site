import { sha256Hex } from './hash';
import type { EngineeringCorpus, EngineeringTask } from './types';

export function normalizeCorpusText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export async function dedupeHashFor(question: string, answer: string): Promise<string> {
  return sha256Hex(`${normalizeCorpusText(question)}|${normalizeCorpusText(answer)}`);
}

export function uniqueDedupeHashes(tasks: EngineeringTask[]): boolean {
  const seen = new Set<string>();
  for (const task of tasks) {
    if (seen.has(task.dedupeHash)) return false;
    seen.add(task.dedupeHash);
  }
  return seen.size === tasks.length;
}

export function corpusProvenanceComplete(task: EngineeringTask): boolean {
  return (
    Boolean(task.corpusId) &&
    Boolean(task.sourceKind) &&
    Boolean(task.dedupeHash) &&
    task.contaminationChecked === true &&
    /^[a-f0-9]{64}$/.test(task.dedupeHash)
  );
}

export function overlappingHashes(left: string[], right: string[]): string[] {
  const rightSet = new Set(right);
  return left.filter((hash) => rightSet.has(hash));
}

export async function ledgerQuestionHashes(questions: string[]): Promise<string[]> {
  const hashes: string[] = [];
  for (const question of questions) {
    hashes.push(await sha256Hex(normalizeCorpusText(question)));
  }
  return hashes;
}

export async function engineeringQuestionHashes(corpus: EngineeringCorpus): Promise<string[]> {
  return ledgerQuestionHashes(corpus.tasks.map((task) => task.question));
}
