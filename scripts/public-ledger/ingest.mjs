#!/usr/bin/env node
/**
 * Public Ledger Phase 1 ingest.
 *
 * Fetches NVD CVE API 2.0, the CISA KEV JSON feed, and the daily EPSS CSV.
 * Saves raw responses, hashes them, joins on CVE ID, applies rule set v1,
 * and writes the committed snapshot. Offline mode rebuilds from saved raw
 * files with no network.
 *
 * Usage:
 *   node scripts/public-ledger/ingest.mjs
 *   node scripts/public-ledger/ingest.mjs --offline
 */

import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(ROOT, 'src/data/public-ledger');
const RAW_DIR = path.join(DATA_DIR, 'raw');
const FULL_DIR = path.join(RAW_DIR, 'full');

const SCHEMA_VERSION = '1.0.0';
const RULE_SET_VERSION = 'v1';
const RUN_ID = 'RUN-001';
const WINDOW_DAYS = 7;
const CASE_CAP = 48;
const WATCH_SLOTS = 6;
const DESC_CAP = 280;
const NVD_PAGE = 2000;
const NVD_SLEEP_MS = 6500;
const UA = 'thejohndwilliams-site-public-ledger/1.0 (static snapshot)';

const NVD_BASE = 'https://services.nvd.nist.gov/rest/json/cves/2.0';
const KEV_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
const EPSS_URL = 'https://epss.empiricalsecurity.com/epss_scores-current.csv.gz';

const RULES = [
  { id: 'R1', definition: 'KEV listed: band High.' },
  { id: 'R2', definition: 'EPSS at or above 0.5: raises one band.' },
  { id: 'R3', definition: 'CVSS base 9.0 or higher: raises one band.' },
  { id: 'R4', definition: 'Newly added to KEV within the snapshot window: mark new.' },
];

const BANDS = ['Watch', 'Elevated', 'High'];

const SELECTION_RULE =
  'Seven-day UTC window. Include every CISA KEV entry whose dateAdded falls in the window. Reserve up to six slots for window CVEs with CVSS 7.0 to 8.9 so the Watch band can appear. Fill remaining slots with window CVEs whose CVSS base score is 9.0 or higher, ranked by CVSS, then EPSS, then CVE ID. Cap 48.';

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function utcNow() {
  return new Date();
}

function isoUtc(d) {
  return d.toISOString();
}

function nvdStamp(d) {
  return d.toISOString().replace('Z', '');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeText(value, cap = DESC_CAP) {
  if (value == null) return '';
  let text = String(value);
  text = text.replace(/\u2014/g, ', ');
  text = text.replace(/\s+/g, ' ').trim();
  if (text.startsWith('"') && !text.endsWith('"')) text = text.slice(1).trim();
  if (text.endsWith('"') && !text.startsWith('"')) text = text.slice(0, -1).trim();
  if (text.length > cap) {
    const sliced = text.slice(0, cap - 1);
    const cut = sliced.lastIndexOf(' ');
    text = `${(cut > 40 ? sliced.slice(0, cut) : sliced).trimEnd()}...`;
  }
  return text;
}

function caseId(cveId) {
  return String(cveId).toLowerCase();
}

function raiseBand(band) {
  const i = BANDS.indexOf(band);
  if (i < 0) return 'Watch';
  return BANDS[Math.min(i + 1, BANDS.length - 1)];
}

function pickCvss(metrics) {
  const order = [
    ['cvssMetricV40', '4.0'],
    ['cvssMetricV31', '3.1'],
    ['cvssMetricV30', '3.0'],
    ['cvssMetricV2', '2.0'],
  ];
  for (const [key, version] of order) {
    const rows = metrics?.[key];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    const primary = rows.find((r) => r.type === 'Primary') || rows[0];
    const data = primary?.cvssData || {};
    const score = data.baseScore;
    if (typeof score === 'number') {
      return {
        version,
        baseScore: score,
        severity: data.baseSeverity || primary.baseSeverity || severityFromScore(score),
        vector: data.vectorString || '',
        source: primary.source || '',
      };
    }
  }
  return { version: null, baseScore: null, severity: null, vector: '', source: '' };
}

function severityFromScore(score) {
  if (score >= 9) return 'CRITICAL';
  if (score >= 7) return 'HIGH';
  if (score >= 4) return 'MEDIUM';
  if (score > 0) return 'LOW';
  return 'NONE';
}

function englishDescription(cve) {
  const rows = cve?.descriptions || [];
  const en = rows.find((d) => d.lang === 'en') || rows[0];
  return sanitizeText(en?.value || '');
}

function applyRules({ kev, kevDateAdded, epss, cvss, windowStartDate }) {
  const fired = [];
  let band = 'Watch';
  const flags = [];
  if (kev) {
    fired.push('R1');
    band = 'High';
  }
  if (typeof epss === 'number' && epss >= 0.5) {
    fired.push('R2');
    band = raiseBand(band);
  }
  if (typeof cvss === 'number' && cvss >= 9) {
    fired.push('R3');
    band = raiseBand(band);
  }
  if (kev && kevDateAdded && kevDateAdded >= windowStartDate) {
    fired.push('R4');
    flags.push('new');
  }
  return { band, flags, rulesFired: fired };
}

function recordedStateFor(band, flags) {
  // Written into the snapshot. Not a live operator action.
  if (flags.includes('new')) return 'open';
  if (band === 'Watch') return 'closed';
  return 'reviewed';
}

function stateHistory(state, snapshotAt) {
  const opened = {
    at: snapshotAt,
    state: 'open',
    note: 'Recorded as open when this snapshot was written.',
  };
  if (state === 'open') return [opened];
  if (state === 'reviewed') {
    return [
      opened,
      { at: snapshotAt, state: 'reviewed', note: 'Recorded as reviewed in this static snapshot. Not a live operator action.' },
    ];
  }
  return [
    opened,
    { at: snapshotAt, state: 'closed', note: 'Recorded as closed in this static snapshot. Not a live operator action.' },
  ];
}

function changeKind({ published, lastModified, kevDateAdded, windowStartIso }) {
  if (kevDateAdded && `${kevDateAdded}T00:00:00.000Z` >= windowStartIso.slice(0, 10) + 'T00:00:00.000Z') {
    if (kevDateAdded >= windowStartIso.slice(0, 10)) return 'kev-added';
  }
  if (published && published >= windowStartIso) return 'published';
  if (lastModified && lastModified >= windowStartIso) return 'modified';
  return 'listed';
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: '*/*' },
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return { buf, finalUrl: res.url || url, status: res.status };
}

async function writeRaw(filePath, buf) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, buf);
}

function parseEpss(csvText) {
  const lines = csvText.split(/\r?\n/);
  let modelVersion = '';
  let scoreDate = '';
  const header = lines[0] || '';
  const modelMatch = header.match(/model_version:([^,\s]+)/);
  const dateMatch = header.match(/score_date:([^,\s]+)/);
  if (modelMatch) modelVersion = modelMatch[1];
  if (dateMatch) scoreDate = dateMatch[1];
  const scores = new Map();
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#') || line.startsWith('cve,')) continue;
    const [cve, epss, percentile] = line.split(',');
    if (!cve) continue;
    scores.set(cve, {
      epss: Number(epss),
      percentile: Number(percentile),
    });
  }
  return { modelVersion, scoreDate, scores, header };
}

function nvdPageUrl({ kind, start, end, startIndex }) {
  const params = new URLSearchParams();
  params.set('resultsPerPage', String(NVD_PAGE));
  params.set('startIndex', String(startIndex));
  if (kind === 'pub') {
    params.set('pubStartDate', start);
    params.set('pubEndDate', end);
  } else if (kind === 'mod') {
    params.set('lastModStartDate', start);
    params.set('lastModEndDate', end);
  }
  return `${NVD_BASE}?${params.toString()}`;
}

async function fetchNvdWindow(kind, start, end, fetchedAt) {
  const pages = [];
  let startIndex = 0;
  let total = Infinity;
  while (startIndex < total) {
    if (pages.length > 0) await sleep(NVD_SLEEP_MS);
    const url = nvdPageUrl({ kind, start, end, startIndex });
    const { buf, finalUrl } = await fetchBuffer(url);
    const file = path.join(FULL_DIR, `nvd-${kind}-${String(pages.length).padStart(3, '0')}.json`);
    await writeRaw(file, buf);
    const json = JSON.parse(buf.toString('utf8'));
    total = Number(json.totalResults || 0);
    pages.push({
      url: finalUrl,
      file,
      sha256: sha256(buf),
      bytes: buf.length,
      startIndex,
      count: Array.isArray(json.vulnerabilities) ? json.vulnerabilities.length : 0,
      fetchedAt,
    });
    const got = Array.isArray(json.vulnerabilities) ? json.vulnerabilities.length : 0;
    if (got === 0) break;
    startIndex += got;
  }
  return pages;
}

function collectNvdRecords(pageFiles) {
  const byId = new Map();
  for (const file of pageFiles) {
    const json = JSON.parse(file.buf.toString('utf8'));
    for (const row of json.vulnerabilities || []) {
      const id = row?.cve?.id;
      if (id) byId.set(id, row);
    }
  }
  return byId;
}

async function loadFullRaw() {
  const names = existsSync(FULL_DIR) ? await readdir(FULL_DIR) : [];
  const files = [];
  for (const name of names.sort()) {
    const file = path.join(FULL_DIR, name);
    const buf = await readFile(file);
    files.push({ name, file, buf });
  }
  return files;
}

function inWindowDate(dateStr, startDate, endDate) {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  return d >= startDate && d <= endDate;
}

function selectCases({ nvdById, kevById, epssScores, windowStartDate, windowEndDate }) {
  const selected = new Map();

  for (const [cveId, kev] of kevById) {
    if (inWindowDate(kev.dateAdded, windowStartDate, windowEndDate)) {
      selected.set(cveId, { reason: 'kev-window' });
    }
  }

  const critical = [];
  const high = [];
  for (const [cveId, row] of nvdById) {
    const cvss = pickCvss(row.cve?.metrics);
    const score = cvss.baseScore;
    const epss = epssScores.get(cveId)?.epss ?? -1;
    const item = { cveId, score: score ?? -1, epss };
    if (typeof score === 'number' && score >= 9) critical.push(item);
    else if (typeof score === 'number' && score >= 7) high.push(item);
  }
  const rank = (a, b) => b.score - a.score || b.epss - a.epss || a.cveId.localeCompare(b.cveId);
  critical.sort(rank);
  high.sort(rank);

  for (const item of critical) {
    if (!selected.has(item.cveId)) selected.set(item.cveId, { reason: 'cvss-critical-window' });
  }

  const keep = new Map();
  for (const [id, meta] of selected) {
    if (meta.reason === 'kev-window') keep.set(id, meta);
  }
  const watchPool = high.filter((item) => !keep.has(item.cveId));
  const watchTake = Math.min(WATCH_SLOTS, watchPool.length, Math.max(0, CASE_CAP - keep.size));
  for (const item of watchPool.slice(0, watchTake)) {
    keep.set(item.cveId, { reason: 'cvss-high-window' });
  }
  for (const item of critical) {
    if (keep.size >= CASE_CAP) break;
    if (!keep.has(item.cveId)) keep.set(item.cveId, { reason: 'cvss-critical-window' });
  }
  return keep;
}

function subsetKev(kevJson, ids) {
  const vulns = (kevJson.vulnerabilities || [])
    .filter((v) => ids.has(v.cveID))
    .map((v) => ({
      cveID: v.cveID,
      vendorProject: v.vendorProject,
      product: v.product,
      vulnerabilityName: sanitizeText(v.vulnerabilityName, 200),
      dateAdded: v.dateAdded,
      shortDescription: sanitizeText(v.shortDescription, 400),
      requiredAction: sanitizeText(v.requiredAction, 400),
      dueDate: v.dueDate,
      knownRansomwareCampaignUse: v.knownRansomwareCampaignUse,
    }));
  return {
    title: kevJson.title,
    catalogVersion: kevJson.catalogVersion,
    dateReleased: kevJson.dateReleased,
    count: vulns.length,
    subsetOf: kevJson.count,
    note: 'Subset covering every CVE shown in the snapshot. Notes and third-party linked content are omitted.',
    vulnerabilities: vulns,
  };
}

function subsetNvd(nvdById, ids) {
  const vulnerabilities = [];
  for (const id of [...ids].sort()) {
    const row = nvdById.get(id);
    if (!row) continue;
    const cve = row.cve || {};
    vulnerabilities.push({
      cve: {
        id: cve.id,
        sourceIdentifier: cve.sourceIdentifier,
        published: cve.published,
        lastModified: cve.lastModified,
        vulnStatus: cve.vulnStatus,
        descriptions: (cve.descriptions || []).filter((d) => d.lang === 'en').map((d) => ({
          lang: d.lang,
          value: sanitizeText(d.value, 1200),
        })),
        metrics: cve.metrics || {},
        cisaExploitAdd: cve.cisaExploitAdd || null,
        cisaActionDue: cve.cisaActionDue || null,
        cisaVulnerabilityName: cve.cisaVulnerabilityName ? sanitizeText(cve.cisaVulnerabilityName, 200) : null,
      },
    });
  }
  return {
    format: 'NVD_CVE',
    version: '2.0',
    note: 'Subset covering every CVE shown. Derived from NVD data. Configurations and reference lists omitted.',
    totalResults: vulnerabilities.length,
    vulnerabilities,
  };
}

function subsetEpss(header, scores, ids) {
  const lines = [header, 'cve,epss,percentile'];
  for (const id of [...ids].sort()) {
    const row = scores.get(id);
    if (!row) continue;
    lines.push(`${id},${row.epss},${row.percentile}`);
  }
  return `${lines.join('\n')}\n`;
}

function buildCases({ selected, nvdById, kevById, epssScores, hashes, fetched, snapshotAt, windowStartIso, windowStartDate }) {
  const cases = [];
  for (const cveId of [...selected.keys()].sort()) {
    const nvd = nvdById.get(cveId)?.cve;
    const kev = kevById.get(cveId) || null;
    const epssRow = epssScores.get(cveId) || null;
    const cvss = pickCvss(nvd?.metrics);
    const description = englishDescription(nvd) || sanitizeText(kev?.shortDescription || kev?.vulnerabilityName || cveId);
    const rules = applyRules({
      kev: Boolean(kev),
      kevDateAdded: kev?.dateAdded || nvd?.cisaExploitAdd || null,
      epss: epssRow?.epss ?? null,
      cvss: cvss.baseScore,
      windowStartDate,
    });
    const recordedState = recordedStateFor(rules.band, rules.flags);
    const published = nvd?.published || null;
    const lastModified = nvd?.lastModified || null;
    const kind = changeKind({
      published,
      lastModified,
      kevDateAdded: kev?.dateAdded || null,
      windowStartIso,
    });
    const changeHistory = [];
    if (published) changeHistory.push({ at: published, kind: 'published', line: 'NVD published date.' });
    if (lastModified) changeHistory.push({ at: lastModified, kind: 'modified', line: 'NVD last modified date.' });
    if (kev?.dateAdded) changeHistory.push({ at: `${kev.dateAdded}T00:00:00.000Z`, kind: 'kev-added', line: 'CISA KEV dateAdded.' });

    cases.push({
      id: caseId(cveId),
      cveId,
      description,
      severity: cvss.severity,
      cvss: cvss.baseScore,
      cvssVersion: cvss.version,
      cvssVector: cvss.vector,
      kev: Boolean(kev),
      kevDateAdded: kev?.dateAdded || null,
      kevDueDate: kev?.dueDate || null,
      vendorProject: kev?.vendorProject ? sanitizeText(kev.vendorProject, 80) : null,
      product: kev?.product ? sanitizeText(kev.product, 80) : null,
      epss: epssRow ? epssRow.epss : null,
      epssPercentile: epssRow ? epssRow.percentile : null,
      changeKind: kind,
      band: rules.band,
      flags: rules.flags,
      rulesFired: rules.rulesFired,
      recordedState,
      stateHistory: stateHistory(recordedState, snapshotAt),
      changeHistory,
      published,
      lastModified,
      vulnStatus: nvd?.vulnStatus || null,
      evidence: {
        nvd: nvd
          ? {
              source: 'NVD',
              label: 'Derived from NVD data',
              url: `https://nvd.nist.gov/vuln/detail/${cveId}`,
              fetchedAt: fetched.nvd,
              sha256: hashes.nvdSubset,
              fields: {
                published,
                lastModified,
                vulnStatus: nvd.vulnStatus || null,
                cvssBase: cvss.baseScore,
                cvssVersion: cvss.version,
                cvssVector: cvss.vector,
                cvssSeverity: cvss.severity,
                description,
              },
            }
          : null,
        kev: kev
          ? {
              source: 'CISA KEV',
              url: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
              fetchedAt: fetched.kev,
              sha256: hashes.kevSubset,
              fields: {
                dateAdded: kev.dateAdded,
                dueDate: kev.dueDate,
                vendorProject: sanitizeText(kev.vendorProject, 80),
                product: sanitizeText(kev.product, 80),
                vulnerabilityName: sanitizeText(kev.vulnerabilityName, 200),
                shortDescription: sanitizeText(kev.shortDescription, 400),
                requiredAction: sanitizeText(kev.requiredAction, 400),
                knownRansomwareCampaignUse: kev.knownRansomwareCampaignUse || null,
              },
            }
          : null,
        epss: epssRow
          ? {
              source: 'FIRST EPSS',
              url: 'https://www.first.org/epss',
              fetchedAt: fetched.epss,
              sha256: hashes.epssSubset,
              fields: {
                epss: epssRow.epss,
                percentile: epssRow.percentile,
              },
            }
          : null,
      },
    });
  }

  const bandOrder = { High: 0, Elevated: 1, Watch: 2 };
  cases.sort((a, b) => bandOrder[a.band] - bandOrder[b.band] || (b.epss ?? -1) - (a.epss ?? -1) || a.cveId.localeCompare(b.cveId));
  return cases;
}

function countBy(cases, key) {
  const out = {};
  for (const c of cases) {
    const k = c[key];
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}

async function runOnline() {
  await mkdir(FULL_DIR, { recursive: true });
  const now = utcNow();
  const snapshotAt = isoUtc(now);
  const windowEnd = now;
  const windowStart = new Date(now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const windowStartIso = isoUtc(windowStart);
  const windowEndIso = isoUtc(windowEnd);
  const windowStartDate = windowStartIso.slice(0, 10);
  const windowEndDate = windowEndIso.slice(0, 10);
  const nvdStart = nvdStamp(windowStart);
  const nvdEnd = nvdStamp(windowEnd);

  const status = { nvd: 'ok', kev: 'ok', epss: 'ok' };
  const errors = [];
  const fetched = { nvd: snapshotAt, kev: snapshotAt, epss: snapshotAt };
  const fullHashes = {};
  const fullCounts = {};

  let kevJson = null;
  try {
    const { buf, finalUrl } = await fetchBuffer(KEV_URL);
    fetched.kev = isoUtc(utcNow());
    await writeRaw(path.join(FULL_DIR, 'kev.json'), buf);
    fullHashes.kev = sha256(buf);
    kevJson = JSON.parse(buf.toString('utf8'));
    fullCounts.kev = Array.isArray(kevJson.vulnerabilities) ? kevJson.vulnerabilities.length : 0;
    kevJson._finalUrl = finalUrl;
  } catch (err) {
    status.kev = 'failed';
    errors.push(`KEV: ${err.message}`);
  }

  let epssParsed = { modelVersion: '', scoreDate: '', scores: new Map(), header: '' };
  try {
    const { buf, finalUrl } = await fetchBuffer(EPSS_URL);
    fetched.epss = isoUtc(utcNow());
    await writeRaw(path.join(FULL_DIR, 'epss.csv.gz'), buf);
    fullHashes.epss = sha256(buf);
    const csv = gunzipSync(buf).toString('utf8');
    await writeRaw(path.join(FULL_DIR, 'epss.csv'), Buffer.from(csv, 'utf8'));
    epssParsed = parseEpss(csv);
    fullCounts.epss = epssParsed.scores.size;
    epssParsed.finalUrl = finalUrl;
  } catch (err) {
    status.epss = 'failed';
    errors.push(`EPSS: ${err.message}`);
  }

  const nvdPages = [];
  try {
    fetched.nvd = isoUtc(utcNow());
    const pubPages = await fetchNvdWindow('pub', nvdStart, nvdEnd, fetched.nvd);
    await sleep(NVD_SLEEP_MS);
    const modPages = await fetchNvdWindow('mod', nvdStart, nvdEnd, fetched.nvd);
    nvdPages.push(...pubPages, ...modPages);
    fullCounts.nvdPublished = pubPages.reduce((n, p) => n + p.count, 0);
    fullCounts.nvdModified = modPages.reduce((n, p) => n + p.count, 0);
    const hash = createHash('sha256');
    for (const page of nvdPages) {
      const buf = await readFile(page.file);
      hash.update(buf);
    }
    fullHashes.nvd = hash.digest('hex');
  } catch (err) {
    status.nvd = 'failed';
    errors.push(`NVD: ${err.message}`);
  }

  const fullFiles = await loadFullRaw();
  const nvdPageBufs = fullFiles.filter((f) => f.name.startsWith('nvd-') && f.name.endsWith('.json'));
  const nvdById = collectNvdRecords(nvdPageBufs);

  const kevById = new Map();
  if (kevJson) {
    for (const v of kevJson.vulnerabilities || []) kevById.set(v.cveID, v);
  }

  const missingNvd = [];
  for (const cveId of kevById.keys()) {
    const kev = kevById.get(cveId);
    if (inWindowDate(kev.dateAdded, windowStartDate, windowEndDate) && !nvdById.has(cveId)) {
      missingNvd.push(cveId);
    }
  }
  for (const cveId of missingNvd) {
    try {
      await sleep(NVD_SLEEP_MS);
      const url = `${NVD_BASE}?cveId=${encodeURIComponent(cveId)}`;
      const { buf } = await fetchBuffer(url);
      const file = path.join(FULL_DIR, `nvd-id-${cveId}.json`);
      await writeRaw(file, buf);
      const json = JSON.parse(buf.toString('utf8'));
      for (const row of json.vulnerabilities || []) {
        if (row?.cve?.id) nvdById.set(row.cve.id, row);
      }
    } catch (err) {
      status.nvd = status.nvd === 'ok' ? 'partial' : status.nvd;
      errors.push(`NVD ${cveId}: ${err.message}`);
    }
  }

  return finalize({
    snapshotAt,
    windowStartIso,
    windowEndIso,
    windowStartDate,
    windowEndDate,
    nvdById,
    kevById,
    kevJson,
    epssParsed,
    status,
    errors,
    fetched,
    fullHashes,
    fullCounts,
    nvdPages,
  });
}

async function runOffline() {
  const subsetNvdPath = path.join(RAW_DIR, 'nvd-subset.json');
  const subsetKevPath = path.join(RAW_DIR, 'kev-subset.json');
  const subsetEpssPath = path.join(RAW_DIR, 'epss-subset.csv');
  const manifestPath = path.join(DATA_DIR, 'manifest.json');
  if (!existsSync(subsetNvdPath) || !existsSync(subsetKevPath) || !existsSync(subsetEpssPath) || !existsSync(manifestPath)) {
    throw new Error('Offline mode needs committed raw subsets and manifest.json');
  }
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const nvdBuf = await readFile(subsetNvdPath);
  const kevBuf = await readFile(subsetKevPath);
  const epssBuf = await readFile(subsetEpssPath);
  const nvdJson = JSON.parse(nvdBuf.toString('utf8'));
  const kevJson = JSON.parse(kevBuf.toString('utf8'));
  const epssParsed = parseEpss(epssBuf.toString('utf8'));
  const nvdById = new Map();
  for (const row of nvdJson.vulnerabilities || []) {
    if (row?.cve?.id) nvdById.set(row.cve.id, row);
  }
  const kevById = new Map();
  for (const v of kevJson.vulnerabilities || []) kevById.set(v.cveID, v);

  const snapshotAt = manifest.snapshotAt;
  const windowStartIso = manifest.window.start;
  const windowEndIso = manifest.window.end;
  return finalize({
    snapshotAt,
    windowStartIso,
    windowEndIso,
    windowStartDate: windowStartIso.slice(0, 10),
    windowEndDate: windowEndIso.slice(0, 10),
    nvdById,
    kevById,
    kevJson,
    epssParsed,
    status: {
      nvd: manifest.sources.find((s) => s.id === 'nvd')?.status || 'ok',
      kev: manifest.sources.find((s) => s.id === 'kev')?.status || 'ok',
      epss: manifest.sources.find((s) => s.id === 'epss')?.status || 'ok',
    },
    errors: manifest.errors || [],
    fetched: {
      nvd: manifest.sources.find((s) => s.id === 'nvd')?.fetchedAt,
      kev: manifest.sources.find((s) => s.id === 'kev')?.fetchedAt,
      epss: manifest.sources.find((s) => s.id === 'epss')?.fetchedAt,
    },
    fullHashes: {
      nvd: manifest.sources.find((s) => s.id === 'nvd')?.fullFeedSha256,
      kev: manifest.sources.find((s) => s.id === 'kev')?.fullFeedSha256,
      epss: manifest.sources.find((s) => s.id === 'epss')?.fullFeedSha256,
    },
    fullCounts: manifest.fullCounts || {},
    nvdPages: manifest.nvdPages || [],
    offline: true,
    committedHashes: {
      nvdSubset: sha256(nvdBuf),
      kevSubset: sha256(kevBuf),
      epssSubset: sha256(epssBuf),
    },
  });
}

async function finalize(ctx) {
  const {
    snapshotAt, windowStartIso, windowEndIso, windowStartDate, windowEndDate,
    nvdById, kevById, kevJson, epssParsed, status, errors, fetched, fullHashes, fullCounts, nvdPages,
  } = ctx;

  const selected = selectCases({
    nvdById,
    kevById,
    epssScores: epssParsed.scores,
    windowStartDate,
    windowEndDate,
  });
  const ids = new Set(selected.keys());

  await mkdir(RAW_DIR, { recursive: true });
  const nvdSubset = subsetNvd(nvdById, ids);
  const kevSubset = subsetKev(kevJson || { vulnerabilities: [], count: 0 }, ids);
  const epssSubset = subsetEpss(epssParsed.header || '#model_version:unknown,score_date:unknown', epssParsed.scores, ids);

  const nvdSubsetBuf = Buffer.from(`${JSON.stringify(nvdSubset, null, 2)}\n`, 'utf8');
  const kevSubsetBuf = Buffer.from(`${JSON.stringify(kevSubset, null, 2)}\n`, 'utf8');
  const epssSubsetBuf = Buffer.from(epssSubset, 'utf8');

  if (!ctx.offline) {
    await writeFile(path.join(RAW_DIR, 'nvd-subset.json'), nvdSubsetBuf);
    await writeFile(path.join(RAW_DIR, 'kev-subset.json'), kevSubsetBuf);
    await writeFile(path.join(RAW_DIR, 'epss-subset.csv'), epssSubsetBuf);
  }

  const hashes = ctx.committedHashes || {
    nvdSubset: sha256(nvdSubsetBuf),
    kevSubset: sha256(kevSubsetBuf),
    epssSubset: sha256(epssSubsetBuf),
  };

  const cases = buildCases({
    selected,
    nvdById,
    kevById,
    epssScores: epssParsed.scores,
    hashes,
    fetched,
    snapshotAt,
    windowStartIso,
    windowStartDate,
  });

  const failed = Object.values(status).filter((s) => s !== 'ok').length;
  const runStatus = failed === 0 ? 'ok' : failed === 3 ? 'failed' : 'partial';

  const snapshot = {
    schemaVersion: SCHEMA_VERSION,
    ruleSetVersion: RULE_SET_VERSION,
    runId: RUN_ID,
    runStatus,
    snapshotAt,
    label: 'Static snapshot',
    window: { start: windowStartIso, end: windowEndIso, days: WINDOW_DAYS },
    selectionRule: SELECTION_RULE,
    rules: RULES,
    counts: {
      records: cases.length,
      kevMatches: cases.filter((c) => c.kev).length,
      byBand: {
        High: cases.filter((c) => c.band === 'High').length,
        Elevated: cases.filter((c) => c.band === 'Elevated').length,
        Watch: cases.filter((c) => c.band === 'Watch').length,
      },
      byState: {
        open: cases.filter((c) => c.recordedState === 'open').length,
        reviewed: cases.filter((c) => c.recordedState === 'reviewed').length,
        closed: cases.filter((c) => c.recordedState === 'closed').length,
      },
    },
    sources: {
      nvd: { sha256: hashes.nvdSubset, fetchedAt: fetched.nvd },
      kev: { sha256: hashes.kevSubset, fetchedAt: fetched.kev },
      epss: { sha256: hashes.epssSubset, fetchedAt: fetched.epss, modelVersion: epssParsed.modelVersion, scoreDate: epssParsed.scoreDate },
    },
    history: [
      {
        date: snapshotAt.slice(0, 10),
        runId: RUN_ID,
        line: `Static snapshot written with ${cases.length} records.`,
      },
    ],
    cases,
    notes: [
      'Source descriptions are stored as plain text. Em-dash characters in source text are replaced with a comma during normalization.',
      'KEV notes and third-party linked content are omitted.',
      'Normalized NVD fields are derived from NVD data.',
    ],
  };

  const snapshotBuf = Buffer.from(`${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');

  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    ruleSetVersion: RULE_SET_VERSION,
    runId: RUN_ID,
    runStatus,
    snapshotAt,
    snapshotSha256: sha256(snapshotBuf),
    window: snapshot.window,
    selectionRule: SELECTION_RULE,
    epssModelVersion: epssParsed.modelVersion,
    epssScoreDate: epssParsed.scoreDate,
    rawSubset: true,
    rawNote: 'Full feeds exceeded the size target. Committed raw files are subsets covering every CVE shown. SHA-256 values in sources[].sha256 match those committed files. fullFeedSha256 is the hash of the original download.',
    sources: [
      {
        id: 'nvd',
        name: 'NVD CVE API 2.0',
        url: NVD_BASE,
        fetchedAt: fetched.nvd,
        status: status.nvd,
        sha256: hashes.nvdSubset,
        fullFeedSha256: fullHashes.nvd || null,
        recordCount: nvdById.size,
        subsetCount: nvdSubset.vulnerabilities.length,
        rawFile: 'src/data/public-ledger/raw/nvd-subset.json',
      },
      {
        id: 'kev',
        name: 'CISA Known Exploited Vulnerabilities',
        url: KEV_URL,
        fetchedAt: fetched.kev,
        status: status.kev,
        sha256: hashes.kevSubset,
        fullFeedSha256: fullHashes.kev || null,
        recordCount: fullCounts.kev || kevById.size,
        subsetCount: kevSubset.vulnerabilities.length,
        rawFile: 'src/data/public-ledger/raw/kev-subset.json',
      },
      {
        id: 'epss',
        name: 'FIRST EPSS daily scores',
        url: EPSS_URL,
        fetchedAt: fetched.epss,
        status: status.epss,
        sha256: hashes.epssSubset,
        fullFeedSha256: fullHashes.epss || null,
        recordCount: fullCounts.epss || epssParsed.scores.size,
        subsetCount: [...ids].filter((id) => epssParsed.scores.has(id)).length,
        rawFile: 'src/data/public-ledger/raw/epss-subset.csv',
        modelVersion: epssParsed.modelVersion,
      },
    ],
    counts: snapshot.counts,
    fullCounts,
    nvdPages: (nvdPages || []).map((p) => ({ url: p.url, sha256: p.sha256, count: p.count, startIndex: p.startIndex })),
    errors,
    attribution: {
      nvd: 'This product uses the NVD API but is not endorsed or certified by the NVD.',
      kev: 'Known Exploited Vulnerabilities catalog, CISA, distributed under CC0 1.0. Not endorsed by CISA or DHS.',
      epss: 'EPSS scores: see EPSS at https://www.first.org/epss',
    },
  };

  await writeFile(path.join(DATA_DIR, 'snapshot.json'), snapshotBuf);
  await writeFile(path.join(DATA_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  if (ctx.offline) {
    console.log('offline rebuild wrote snapshot and manifest from committed raw subsets');
  }

  console.log(`run ${RUN_ID} status=${runStatus} records=${cases.length} kev=${snapshot.counts.kevMatches}`);
  if (errors.length) {
    for (const e of errors) console.error(e);
  }
  if (runStatus === 'failed') process.exitCode = 1;
}

async function runFromFull() {
  const manifestPath = path.join(DATA_DIR, 'manifest.json');
  if (!existsSync(path.join(FULL_DIR, 'kev.json')) || !existsSync(manifestPath)) {
    throw new Error('from-full needs saved raw feeds and the current manifest');
  }
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const kevBuf = await readFile(path.join(FULL_DIR, 'kev.json'));
  const kevJson = JSON.parse(kevBuf.toString('utf8'));
  const epssGz = await readFile(path.join(FULL_DIR, 'epss.csv.gz'));
  const csv = existsSync(path.join(FULL_DIR, 'epss.csv'))
    ? await readFile(path.join(FULL_DIR, 'epss.csv'), 'utf8')
    : gunzipSync(epssGz).toString('utf8');
  const epssParsed = parseEpss(csv);
  const fullFiles = await loadFullRaw();
  const nvdPageBufs = fullFiles.filter((f) => f.name.startsWith('nvd-') && f.name.endsWith('.json'));
  const nvdById = collectNvdRecords(nvdPageBufs);
  const kevById = new Map();
  for (const v of kevJson.vulnerabilities || []) kevById.set(v.cveID, v);
  return finalize({
    snapshotAt: manifest.snapshotAt,
    windowStartIso: manifest.window.start,
    windowEndIso: manifest.window.end,
    windowStartDate: manifest.window.start.slice(0, 10),
    windowEndDate: manifest.window.end.slice(0, 10),
    nvdById,
    kevById,
    kevJson,
    epssParsed,
    status: {
      nvd: manifest.sources.find((s) => s.id === 'nvd')?.status || 'ok',
      kev: manifest.sources.find((s) => s.id === 'kev')?.status || 'ok',
      epss: manifest.sources.find((s) => s.id === 'epss')?.status || 'ok',
    },
    errors: manifest.errors || [],
    fetched: {
      nvd: manifest.sources.find((s) => s.id === 'nvd')?.fetchedAt,
      kev: manifest.sources.find((s) => s.id === 'kev')?.fetchedAt,
      epss: manifest.sources.find((s) => s.id === 'epss')?.fetchedAt,
    },
    fullHashes: {
      nvd: manifest.sources.find((s) => s.id === 'nvd')?.fullFeedSha256,
      kev: manifest.sources.find((s) => s.id === 'kev')?.fullFeedSha256,
      epss: manifest.sources.find((s) => s.id === 'epss')?.fullFeedSha256,
    },
    fullCounts: manifest.fullCounts || {},
    nvdPages: manifest.nvdPages || [],
  });
}

const offline = process.argv.includes('--offline');
const fromFull = process.argv.includes('--from-full');
const runner = offline ? runOffline : fromFull ? runFromFull : runOnline;
runner().catch((err) => {
  console.error(err);
  process.exit(1);
});
