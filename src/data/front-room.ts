/**
 * The front room: the photographs that stand for the rest, in the order they
 * are walked. Change the list to change the room. A row holds one photograph
 * (full, or small with more black around it) or a pair of tall ones.
 *
 * Proposed 2026-12-28; the choice is John's. Since roadmap 2 the bodies of
 * work (bodies.ts) hang first and these are the photographs that stand alone:
 * 8 to 14, none of them in a body, and none that also closes a page.
 */
export interface FrontRow {
  hang: 'full' | 'small' | 'pair';
  side?: 'left' | 'right';
  files: string[];
}

export const FRONT_ROOM: FrontRow[] = [
  { hang: 'pair', files: ['dscf0261', 'img-0075'] },
  { hang: 'full', files: ['img-6662'] },
  { hang: 'pair', files: ['img-0132', 'dscf0674'] },
  { hang: 'small', files: ['7r51848'] },
  { hang: 'pair', files: ['dscf1032', 'dscf1022'] },
  { hang: 'full', files: ['7r51018-enhanced-sr'] },
  { hang: 'full', files: ['dsc-0014'] },
];
