import snapshot from '../data/public-ledger/snapshot.json';
import manifest from '../data/public-ledger/manifest.json';

export type LedgerBand = 'High' | 'Elevated' | 'Watch';
export type LedgerState = 'open' | 'reviewed' | 'closed';

export type LedgerCase = (typeof snapshot.cases)[number];

export const ledgerSnapshot = snapshot;
export const ledgerManifest = manifest;

export const RULE_IDS = ['R1', 'R2', 'R3', 'R4'] as const;

export const NVD_NOTICE = 'This product uses the NVD API but is not endorsed or certified by the NVD.';
export const KEV_NOTICE = 'Known Exploited Vulnerabilities catalog, CISA, distributed under CC0 1.0. Not endorsed by CISA or DHS.';
export const EPSS_NOTICE = 'EPSS scores: see EPSS at https://www.first.org/epss';
export const EPSS_CITATION =
  'Jay Jacobs, Sasha Romanosky, Benjamin Edwards, Michael Roytman, Idris Adjerid, (2021), Exploit Prediction Scoring System, Digital Threats Research and Practice, 2(3)';
export const CLEAN_ROOM =
  'Built from public data published by NVD, CISA and FIRST, with code written for this site. No private or employer data.';

const ALLOWED_HOSTS = new Set([
  'nvd.nist.gov',
  'services.nvd.nist.gov',
  'www.cisa.gov',
  'cisa.gov',
  'www.first.org',
  'first.org',
  'epss.empiricalsecurity.com',
  'github.com',
]);

export function snapshotDateLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function formatEpss(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'n/a';
  return value.toFixed(5);
}

export function formatPercentile(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'n/a';
  return `${(value * 100).toFixed(3)}%`;
}

export function formatScore(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'n/a';
  return value.toFixed(1);
}

export function allowedSourceHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_HOSTS.has(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function caseHref(id: string): string {
  return `/work/public-ledger/cases/${id}/`;
}

export function ruleDefinition(id: string): string {
  return snapshot.rules.find((r) => r.id === id)?.definition || id;
}

export function casesByBand(band: LedgerBand): LedgerCase[] {
  return snapshot.cases.filter((c) => c.band === band);
}

export function casesByState(state: LedgerState): LedgerCase[] {
  return snapshot.cases.filter((c) => c.recordedState === state);
}

/** The record's own name, or the first words of its description. */
export function caseName(row: LedgerCase): string {
  const name = row.evidence.kev?.fields.vulnerabilityName;
  return name ? name.replace(/ Vulnerability$/, '') : row.description;
}

const META_MAX = 160;
const TRAILING_STOP = new Set([
  'from', 'the', 'a', 'an', 'of', 'to', 'in', 'and', 'or', 'by', 'for', 'with',
  'this', 'that', 'as', 'at', 'on', 'into', 'than', 'then', 'if', 'when', 'where',
  'which', 'who', 'whom', 'via', 'per', 'vs',
  'could', 'would', 'should', 'can', 'may', 'might', 'must',
  'allow', 'result', 'create',
]);

function lastToken(text: string): string {
  const match = text.trim().match(/([A-Za-z0-9&]+)$/);
  return match ? match[1].toLowerCase() : '';
}

function stripEllipsis(text: string): string {
  return text.replace(/(?:\.\.\.|…)+$/g, '').trim();
}

function dropTrailingConnectors(text: string): string {
  let out = stripEllipsis(text).replace(/[\s,;:&]+$/g, '');
  while (out) {
    const token = lastToken(out);
    if (!token || (!TRAILING_STOP.has(token) && token !== '&')) break;
    out = out.replace(new RegExp(`(?:^|\\s)${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), '');
    out = stripEllipsis(out).replace(/[\s,;:&]+$/g, '');
  }
  return out;
}

function clipAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const words = text.split(' ');
  let out = '';
  for (const word of words) {
    const next = out ? `${out} ${word}` : word;
    if (next.length > max) break;
    out = next;
  }
  return out || text.slice(0, max);
}

function lastSentenceWithin(text: string, max: number): string {
  const window = text.slice(0, max);
  let end = -1;
  for (let i = 0; i < window.length; i += 1) {
    const ch = window[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    const prev = i > 0 ? window[i - 1] : '';
    const next = i + 1 < window.length ? window[i + 1] : '';
    if (/[A-Za-z]/.test(prev) && (next === '' || /\s/.test(next))) end = i;
  }
  return end >= 0 ? window.slice(0, end + 1) : '';
}

/** Search snippet for a case page: CVE id, then a trimmed summary, ending cleanly. */
export function caseMetaDescription(cveId: string, summary: string): string {
  const clean = stripEllipsis(summary.replace(/\u2014/g, ', ').replace(/\s+/g, ' ').trim());
  let text = `${cveId}: ${clean}`;
  if (text.length > META_MAX) {
    const sentence = lastSentenceWithin(text, META_MAX);
    text = sentence.length >= 90 ? sentence : clipAtWord(text, META_MAX);
  }
  text = dropTrailingConnectors(text);
  if (text.length > META_MAX) text = dropTrailingConnectors(clipAtWord(text, META_MAX));
  return text;
}

/** 0.99961 reads 99.96. */
export function percentile(row: LedgerCase): string {
  return typeof row.epssPercentile === 'number' ? (Math.floor(row.epssPercentile * 1e4) / 100).toFixed(2) : 'n/a';
}

/** EPSS is the chance of an attack within 30 days: 0.99844 reads 99.8. */
export function chance(row: LedgerCase): string {
  if (typeof row.epss !== 'number') return 'n/a';
  const pct = row.epss * 100;
  return pct < 0.1 ? 'under 0.1' : (Math.floor(pct * 10) / 10).toFixed(1);
}

/** The four rules, in words. The coded definitions are in the snapshot. */
export const RULE_WORDS: Record<string, string> = {
  R1: 'CISA lists it as already exploited: High.',
  R2: 'The chance of an attack is 50% or more: up one.',
  R3: 'Severity is 9.0 or higher: up one.',
  R4: 'CISA added it that same week: marked new.',
};

export function dayLabel(iso: string): string {
  return snapshotDateLabel(iso.length === 10 ? `${iso}T00:00:00Z` : `${iso.replace(/Z$/, '')}Z`);
}

/** Whole days between two dates, said the way a person would. */
export function between(a: string, b: string): string {
  const day = (s: string) => Date.parse(`${s.slice(0, 10)}T00:00:00Z`) / 864e5;
  const days = day(b) - day(a);
  if (days <= 0) return 'Same day';
  if (days < 61) return days === 1 ? '1 day' : `${days} days`;
  const months = Math.round(days / 30.44);
  if (months < 24) return `${months} months`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${years} years, ${rest} ${rest === 1 ? 'month' : 'months'}` : `${years} years`;
}
