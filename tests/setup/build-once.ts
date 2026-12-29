import { execSync } from 'node:child_process';

/**
 * The site is built once, before any test file runs, and every lock reads that
 * one dist/. Test files run side by side: when they each built for themselves,
 * one could empty dist/ while another was writing or reading it (failed twice in
 * CI, 2026-12-28 and 2026-12-29). No test may build the site again.
 */
export default function setup(): void {
  execSync('npm run build', { stdio: 'pipe', timeout: 180_000 });
}
