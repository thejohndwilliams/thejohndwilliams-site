/**
 * The six studies, one finding each. Every number is read from the data or
 * run through the code its study publishes, so the sentence and the picture
 * cannot drift from the proof. Home shows them small; /work/ shows them large
 * and labelled.
 */
import enforcement from '../data/enforcement-sample.json';
import ledger from '../data/public-ledger/snapshot.json';
import triage from '../data/signal-triage.json';
import { decide, type ReviewerInput } from './verification-gate';
import { READERS, READ_N } from './figure-proof';

export const W = 480;
export const H = 150;

// 1. The ledger: one line per record, as tall as its exploit score percentile.
export const cases = [...ledger.cases].sort((a, b) => Number(b.kev) - Number(a.kev) || (b.epssPercentile ?? 0) - (a.epssPercentile ?? 0));
export const kev = cases.filter((c) => c.kev).length;
export const records = cases.length;
export const ticks = cases.map((c, i) => ({
  id: c.id,
  x: 4 + (i * (W - 8)) / (cases.length - 1),
  h: 6 + (c.epssPercentile ?? 0) * (H - 22),
  kev: c.kev,
}));

// 2. Enforcement: every spam message in the test set, sorted by what happened.
export const test = enforcement.test;
export const spam = test.auto_tp + test.review_spam + test.allow_spam;
export const dots = Array.from({ length: spam }, (_, i) => {
  const kind = i < test.auto_tp ? 'taken' : i < test.auto_tp + test.review_spam ? 'asked' : 'missed';
  const rows = 6;
  const cols = Math.ceil(spam / rows);
  return { kind, x: 10 + Math.floor(i / rows) * ((W - 20) / (cols - 1)), y: 20 + (i % rows) * 22, d: Math.floor(i / rows) };
});

// 3. Verification: the published rule run on every pair of answers.
export const answers: Array<ReviewerInput & { say: string }> = [
  { returned: 'pass', cited: true, downgraded: false, say: 'Passed, with proof' },
  { returned: 'pass', cited: false, downgraded: false, say: 'Passed, no proof' },
  { returned: 'fail', cited: false, downgraded: false, say: 'Failed' },
  { returned: 'prose', cited: false, downgraded: false, say: 'Wrote prose' },
  { returned: 'none', cited: false, downgraded: false, say: 'No answer' },
];
export const pairs = answers.flatMap((a, y) => answers.map((b, x) => ({ x, y, pass: decide([a, b], 'strict').decision === 'PASS' })));
const passing = pairs.filter((p) => p.pass).length;

// 4. Figures: requests read entirely right, before and after quotes were required.
const plainRow = READERS.find((r) => r.reader === 'One form');
const quotedRow = READERS.find((r) => r.reader === 'Form with quotes');
if (!plainRow || !quotedRow) throw new Error('findings: the reading test rows moved');
export const plain = plainRow.hosted;
export const quoted = quotedRow.hosted;
export const reads = Array.from({ length: READ_N }, (_, i) => ({ x: 10 + (i % 24) * 20, y: 30 + Math.floor(i / 24) * 30, before: i < plain, right: i < quoted, d: i % 24 }));

// 5. Oversight: the five acts that wait at a gate.
export const acts = ['Send', 'Spend', 'Publish', 'Delete', 'Sign'];

// 6. Triage: what the anchor words catch, and what clears every gate.
export const last = triage.stages[triage.stages.length - 1];
const top = Math.max(...triage.ungated_series);
const px = (i: number) => 4 + (i * (W - 8)) / (triage.meta.windows - 1);
const line = (s: number[]) => s.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${(H - 10 - (v / top) * (H - 40)).toFixed(1)}`).join('');
export const windowOf = (utc: string) => {
  const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  return (min(utc) - min(triage.meta.start_utc)) / triage.meta.window_minutes;
};
export const noise = line(triage.ungated_series);
export const signal = line(triage.gated_series);
export const warned = px(windowOf(last.detect_time));
export const posted = px(triage.meta.status_ack_window);
export const postedAt = triage.meta.status_ack_utc;

// 7. Coursework: every government record in the breach data the paper was
// written from (Privacy Rights Clearinghouse, 2009 to 2018), by its cause code:
// DISC, HACK, PORT, INSD, PHYS. The other 25 are STAT (9) and unknown (16). The
// file is data/BreachProjectData_2009-2018.xlsx in the paper's repository.
export const causes = [
  { name: 'Disclosed by mistake', n: 150 },
  { name: 'Hacked', n: 123 },
  { name: 'Lost devices', n: 71 },
  { name: 'Insiders', n: 60 },
  { name: 'Lost paper', n: 59 },
];
export const breaches = causes.reduce((a, c) => a + c.n, 0) + 25;

// 8. Coursework: the access model in the data center framework, five zones deep.
export const zones = Array.from({ length: 5 }, (_, i) => ({ x: 5 + i * 45, y: 3 + i * 15, w: W - 10 - i * 90, h: H - 8 - i * 30 }));

export type FindingId = 'ledger' | 'enforcement' | 'verification' | 'proof' | 'oversight' | 'triage' | 'breach' | 'zones';

export interface Finding {
  id: FindingId;
  href: string;
  title: string;
  say: string;
  /** The words in `say` that decide it. They are lit; the rest is quiet. */
  lit: string;
  /** Under the small figure on Home. */
  source: string;
  /** Under the large figure on Work: what kind of work, on what data. */
  meta: string;
  /** What it shows I can do, in the words a hiring manager uses. */
  shows: string;
}

export const FINDINGS: Finding[] = [
  {
    id: 'ledger',
    href: '/work/public-ledger/',
    title: 'The Public Ledger',
    say: `${records} vulnerabilities. ${kev} already exploited.`,
    lit: `${kev} already exploited.`,
    source: 'NVD, CISA and FIRST records',
    meta: 'NVD, CISA and FIRST records. Each line is as tall as its exploit score',
    shows: 'Ranking vulnerabilities from public records',
  },
  {
    id: 'enforcement',
    href: '/work/enforcement-gates/',
    title: 'Precision-Gated Enforcement',
    say: `${test.auto_tp} of ${spam} spam messages caught without a person.`,
    lit: `${test.auto_tp} of ${spam}`,
    source: `Public data. ${test.auto_fp} good messages caught with them`,
    meta: `Personal project, public data. ${test.auto_fp} good messages were caught with them`,
    shows: 'Enforcement thresholds, review bands and appeals. Quality sampling sized to the claim',
  },
  {
    id: 'verification',
    href: '/work/verification-gate/',
    title: 'Adversarial Verification for AI Claims',
    say: `${pairs.length} ways two reviews can end. ${passing === 1 ? 'One passes' : `${passing} pass`}.`,
    lit: `${passing === 1 ? 'One passes' : `${passing} pass`}.`,
    source: 'Drawn by the rule itself',
    meta: 'Personal project, Python. Drawn by the rule itself',
    shows: 'Verifying AI-generated work against raw evidence',
  },
  {
    id: 'proof',
    href: '/work/figure-proof/',
    title: 'Figures That Carry Their Proof',
    say: `Right ${plain} times in ${READ_N}. Made to quote its source, ${quoted}.`,
    lit: `Made to quote its source, ${quoted}.`,
    source: 'Synthetic requests',
    meta: 'Personal research, synthetic requests, one frontier model',
    shows: 'Binding every figure on a live dashboard to its source',
  },
  {
    id: 'oversight',
    href: '/work/agent-governance/',
    title: 'Human Oversight for a Multi-Agent System',
    say: 'Five acts wait for a person.',
    lit: 'a person.',
    source: 'Personal project',
    meta: 'Personal project, mapped to the NIST AI RMF',
    shows: 'Human oversight and approval controls for AI agents',
  },
  {
    id: 'triage',
    href: '/work/signal-triage/',
    title: 'Public-Signal Triage',
    say: `The warning came ${last.lead_minutes} minutes before the status page.`,
    lit: `${last.lead_minutes} minutes`,
    source: 'Synthetic data',
    meta: 'Personal project, synthetic data',
    shows: 'Customer-signal intelligence: sentiment, outages, defects',
  },
];

/** Work done for the degree. Shown on Work after the six, opened on GitHub. */
export const COURSEWORK: Finding[] = [
  {
    id: 'breach',
    href: 'https://github.com/thejohndwilliams/Government-Sector-Cybersecurity-Assessment',
    title: 'Government Sector Breach Assessment',
    say: `${breaches} government breaches. More by mistake than by hacking.`,
    lit: 'More by mistake than by hacking.',
    source: 'Privacy Rights Clearinghouse records',
    meta: 'Baylor MBA coursework. Privacy Rights Clearinghouse records, 2009 to 2018',
    shows: 'Risk assessment to NIST SP 800-30',
  },
  {
    id: 'zones',
    href: 'https://github.com/thejohndwilliams/Healthcare-Security-Strategy-ZetaAlpha',
    title: 'Healthcare Security Strategy',
    say: 'Five zones, from the public door to the vault.',
    lit: 'the vault.',
    source: 'A fictional company',
    meta: 'Baylor MBA capstone, 2024, extended in 2026. The company is fictional',
    shows: 'Security policy aligned to the NIST CSF, then raised to NIST SP 800-53 High',
  },
];
