/** Four photographs, each behind its own glass, on /beyond/: blocks, reeds
 *  and frost. `at` is
 *  where each keeps its detail, in percent: the first stroke runs through that
 *  height, and the clear circle stands there without script. Their
 *  frosted stills come from scripts/build-frost-light.mjs. */
export const BEHIND_GLASS = [
  { file: 'img-6552', name: 'ridge', at: [47, 52], glass: 'blocks' },
  { file: 'dsc-0378', name: 'neon', at: [30, 38], glass: 'reeds' },
  { file: 'img-0078', name: 'violet', at: [58, 74], glass: 'frost' },
  { file: 'img-3094', name: 'thunderhead', at: [66, 40], glass: 'frost' },
] as const;
/** The number each glass goes by in the shader (hero-frost.ts). */
export const GLASSES = ['frost', 'blocks', 'reeds'] as const;
