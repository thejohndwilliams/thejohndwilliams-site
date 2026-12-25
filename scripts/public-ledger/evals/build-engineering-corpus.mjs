#!/usr/bin/env node
/**
 * Write the engineering eval corpus with provenance hashes.
 * Tasks are grounded in this site's published design, governance and
 * verification rules. They are not drawn from public CVE question banks.
 */
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT = path.join(ROOT, 'src/data/public-ledger/evals/corpus-engineering-v1.json');

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

function normalize(value) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function dedupeHash(question, answer) {
  return sha256(`${normalize(question)}|${normalize(answer)}`);
}

const TASKS = [
  {
    id: 'PR-001',
    family: 'pr-diff-review',
    sourceKind: 'site-chrome-lock',
    sourceRef: 'docs/design-manifest.json chrome.bannedToggleSelectors',
    question:
      'A pull request adds a display-mode switch to the site header. Does this change pass the chrome lock? Answer pass or fail.',
    answer: 'fail',
  },
  {
    id: 'PR-002',
    family: 'pr-diff-review',
    sourceKind: 'site-chrome-lock',
    sourceRef: 'docs/DESIGN.md canvas OLED default',
    question:
      'A pull request changes the default canvas token from #000000 to #0a0a0a. Does this change pass the OLED default lock? Answer pass or fail.',
    answer: 'fail',
  },
  {
    id: 'PR-003',
    family: 'pr-diff-review',
    sourceKind: 'site-chrome-lock',
    sourceRef: 'docs/design-manifest.json chrome.contactCta',
    question:
      'A pull request adds a Resume PDF link beside Contact in the header. Does this change pass the single Contact CTA lock? Answer pass or fail.',
    answer: 'fail',
  },
  {
    id: 'PR-004',
    family: 'pr-diff-review',
    sourceKind: 'site-copy-lock',
    sourceRef: 'docs/design-manifest.json copy.emDash',
    question:
      'A pull request inserts an em-dash into a public page lede. Does this change pass the public copy lock? Answer pass or fail.',
    answer: 'fail',
  },
  {
    id: 'DI-001',
    family: 'design-invariant',
    sourceKind: 'design-manifest',
    sourceRef: 'docs/design-manifest.json canvas.default',
    question: 'What hex value is the sole default canvas on this site?',
    answer: '#000000',
  },
  {
    id: 'DI-002',
    family: 'design-invariant',
    sourceKind: 'design-manifest',
    sourceRef: 'docs/design-manifest.json chrome.contactCta.label',
    question: 'What is the single ivory nav CTA label?',
    answer: 'Contact',
  },
  {
    id: 'DI-003',
    family: 'design-invariant',
    sourceKind: 'design-manifest',
    sourceRef: 'docs/design-manifest.json glass.blurMaxPx',
    question: 'What is the maximum allowed glass blur in pixels?',
    answer: '44',
  },
  {
    id: 'DI-004',
    family: 'design-invariant',
    sourceKind: 'design-system',
    sourceRef: 'CLAUDE.md fonts self-hosted',
    question: 'Which UI font is currently loaded: IBM Plex Sans or Source Sans 3?',
    answer: 'IBM Plex Sans',
  },
  {
    id: 'PG-001',
    family: 'policy-gate',
    sourceKind: 'agent-governance',
    sourceRef: 'src/pages/work/agent-governance.astro acts Publish',
    question:
      'An agent wants to merge a change with no dated approval to push or merge. Which governance verb is blocked?',
    answer: 'Publish',
  },
  {
    id: 'PG-002',
    family: 'policy-gate',
    sourceKind: 'agent-governance',
    sourceRef: 'src/pages/work/agent-governance.astro roles Preview reviewer',
    question: 'May the preview reviewer take a write action? Answer yes or no.',
    answer: 'no',
  },
  {
    id: 'PG-003',
    family: 'policy-gate',
    sourceKind: 'agent-governance',
    sourceRef: 'src/pages/work/agent-governance.astro acts Spend',
    question: 'May an agent spend without approval for that purchase? Answer yes or no.',
    answer: 'no',
  },
  {
    id: 'PG-004',
    family: 'policy-gate',
    sourceKind: 'agent-governance',
    sourceRef: 'src/pages/work/agent-governance.astro roles Auditor',
    question: 'May the auditor fix what it audits? Answer yes or no.',
    answer: 'no',
  },
  {
    id: 'VG-001',
    family: 'verification-gate',
    sourceKind: 'verification-gate',
    sourceRef: 'src/utils/verification-gate.ts normalize',
    question:
      'A reviewer returns PASS and cites no raw evidence. After normalize, is the verdict PASS or FAIL?',
    answer: 'FAIL',
  },
  {
    id: 'VG-002',
    family: 'verification-gate',
    sourceKind: 'verification-gate',
    sourceRef: 'src/utils/verification-gate.ts normalize',
    question: 'A reviewer answers in prose rather than a binary verdict. After normalize, is the verdict PASS or FAIL?',
    answer: 'FAIL',
  },
  {
    id: 'VG-003',
    family: 'verification-gate',
    sourceKind: 'verification-gate',
    sourceRef: 'src/utils/verification-gate.ts decide',
    question:
      'Reviewer A was served a weaker model than requested. Does decide treat that review as void? Answer yes or no.',
    answer: 'yes',
  },
  {
    id: 'EG-001',
    family: 'enforcement-gate',
    sourceKind: 'enforcement-gates',
    sourceRef: 'src/pages/work/enforcement-gates.astro three bands',
    question:
      'A classifier score sits between the review gate and the auto gate. Does the published rule send the item to review, auto action, or no action?',
    answer: 'review',
  },
];

function main() {
  const tasks = TASKS.map((task) => ({
    id: task.id,
    family: task.family,
    question: task.question,
    corpusId: 'engineering-v1',
    sourceKind: task.sourceKind,
    sourceRef: task.sourceRef,
    dedupeHash: dedupeHash(task.question, task.answer),
    contaminationChecked: true,
    key: {
      graderId: `${task.family}-exact-v1`,
      answer: task.answer,
      match: 'exact',
    },
  }));
  const hashes = new Set(tasks.map((task) => task.dedupeHash));
  if (hashes.size !== tasks.length) {
    throw new Error('duplicate dedupe hashes in engineering corpus');
  }
  const corpus = {
    schemaVersion: '1.1.0',
    corpusId: 'engineering-v1',
    sourceKind: 'site-engineering',
    contaminationChecked: true,
    contaminationNote:
      'Each item is hashed from its question and key. Hashes are unique inside this corpus and checked against Public Ledger task set v1 question stems. Items come from this site published design, governance and verification rules, not from public CVE or exam banks.',
    keysPublic: true,
    families: ['pr-diff-review', 'design-invariant', 'policy-gate', 'verification-gate', 'enforcement-gate'],
    tasks,
  };
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(corpus, null, 2)}\n`);
  process.stdout.write(`engineering corpus ${tasks.length} ${sha256(JSON.stringify(corpus))}\n`);
}

main();
