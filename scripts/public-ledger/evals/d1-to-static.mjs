#!/usr/bin/env node
/**
 * Convert a D1 JSON export into committed static fallbacks.
 * Documented for a later snapshot. Not scheduled. Does not call Cloudflare.
 *
 * Usage:
 *   node scripts/public-ledger/evals/d1-to-static.mjs path/to/latest.json path/to/history.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT_DIR = path.join(ROOT, 'public/data/public-ledger/evals');

function main() {
  const latestPath = process.argv[2];
  const historyPath = process.argv[3];
  if (!latestPath || !historyPath) {
    process.stderr.write('usage: node scripts/public-ledger/evals/d1-to-static.mjs latest.json history.json\n');
    process.exit(1);
  }
  const latest = JSON.parse(readFileSync(latestPath, 'utf8'));
  const history = JSON.parse(readFileSync(historyPath, 'utf8'));
  latest.source = 'static-fallback';
  history.source = 'static-fallback';
  writeFileSync(path.join(OUT_DIR, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`);
  writeFileSync(path.join(OUT_DIR, 'history.json'), `${JSON.stringify(history, null, 2)}\n`);
}

main();
