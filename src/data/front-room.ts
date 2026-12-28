/**
 * The front room: the photographs that stand for the rest, in the order they
 * are walked. Change the list to change the room. A row holds one photograph
 * (full, or small with more black around it) or a pair of tall ones.
 *
 * Proposed 2026-12-28; the choice is John's. Kept to 12 to 20, and none of
 * them also opens or closes a page except the first, which is Home's own.
 */
export interface FrontRow {
  hang: 'full' | 'small' | 'pair';
  side?: 'left' | 'right';
  files: string[];
}

export const FRONT_ROOM: FrontRow[] = [
  { hang: 'full', files: ['7r52326'] },
  { hang: 'pair', files: ['dscf0261', 'img-0075'] },
  { hang: 'full', files: ['img-6662'] },
  { hang: 'pair', files: ['dscf0671', 'img-0132'] },
  { hang: 'small', side: 'right', files: ['7r52330'] },
  { hang: 'pair', files: ['7r51848', 'dscf1022'] },
  { hang: 'full', files: ['7r51018-enhanced-sr'] },
  { hang: 'small', side: 'left', files: ['7r52314'] },
  { hang: 'full', files: ['dsc-0014'] },
];
