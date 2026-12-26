/**
 * The series (John, 2026-12-26: "series before categories"). A series is a
 * claim about light that can be measured in every frame it hangs. The claims
 * are read from zones.json at build time and test-locked, so the sentence on
 * the page stays true if a photograph changes.
 * Titles are one word, lowercase, per docs/DESIGN.md.
 */
export interface Hung { file: string; title: string }

/** Less than a tenth of the frame falls in Zones VII to X. */
export const ONE_LIGHT: Hung[] = [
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

/** Shadows (Zones I to III) lean blue; the light (VII to X) sits warmer. */
export const TWO_LIGHTS: Hung[] = [
  { file: 'img-6552', title: 'ridge' },
  { file: 'dscf0074', title: 'drift' },
  { file: '7r52330', title: 'cloud' },
  { file: 'img-0061', title: 'rooftop' },
  { file: 'img-3094', title: 'thunderhead' },
  { file: 'img-0078', title: 'violet' },
  { file: 'dsc-0101', title: 'harbor' },
  { file: 'img-7055-enhanced-enhanced-sr', title: 'wildflowers' },
];
/** CIELAB b*: at or below this the shadows are blue, by this much the light is warmer. */
export const TWO_LIGHTS_SHADOW = -15;
export const TWO_LIGHTS_SHIFT = 15;

/** Zones VII to X. */
export const lightShare = (shares: number[]): number => shares.slice(7).reduce((a, b) => a + b, 0);
