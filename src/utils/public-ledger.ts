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
