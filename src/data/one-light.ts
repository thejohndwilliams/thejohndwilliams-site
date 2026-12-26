/**
 * One light. The first series on the site (John, 2026-12-26): eight
 * photographs in which less than a tenth of the frame falls in Zones VII to X.
 * The share is read from zones.json at build time and test-locked, so the
 * sentence on the page stays true if a photograph changes.
 * Titles are one word, lowercase, per docs/DESIGN.md.
 */
export const ONE_LIGHT: Array<{ file: string; title: string }> = [
  { file: 'dscf0671', title: 'lanterns' },
  { file: '7r51848', title: 'storm' },
  { file: 'dscf0261', title: 'stairwell' },
  { file: 'img-0132', title: 'chandelier' },
  { file: 'gv-1fd48bd9', title: 'tower' },
  { file: 'dscf0423', title: 'alley' },
  { file: 'img-3058', title: 'dawn' },
  { file: '7r52035', title: 'sparks' },
];
export const ONE_LIGHT_CEILING = 0.1;

/** Zones VII to X. */
export const lightShare = (shares: number[]): number => shares.slice(7).reduce((a, b) => a + b, 0);
