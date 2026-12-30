/**
 * Every photograph in Summer, once: its title, its year and what is in it.
 * All carry one grade (docs/DESIGN.md, "Summer"). Titles name the thing; the
 * year is the year it was taken. Nothing else is claimed.
 */
import cut from './summer.json';

export type File = keyof typeof cut;
export interface Print { file: File; name: string; year: string; alt: string }

const print = (id: string, name: string, year: string, alt: string): Print => ({ file: `print-${id}` as File, name, year, alt });
export const PRINTS = {
  sailboat: print('sailboat', 'Sailboat', '2023', 'A white sailboat at anchor, gold in the last sun'),
  gate: print('round-gate', 'Gate', '2017', 'A round garden gate in a stone wall, clipped hedges and a fountain beyond it'),
  holmes: print('wing-chair', 'Holmes', '2019', 'Holmes, a black and white dog, asleep in a damask wing chair with his chin on the arm'),
  terrace: print('balustrade', 'Terrace', '2012', 'A sculpted herald blowing two horns above a stone balustrade, against white clouds'),
  piano: print('piano', 'Piano', '2025', 'The last sun on a piano: a lamp, a framed botanical print and old music books'),
  avenue: print('tree-avenue', 'Avenue', '2012', 'A drive under two rows of old trees that meet overhead, light at the far end'),
  fountain: print('lion', 'Fountain', '2011', 'A carved lion\u2019s head pouring water, white stone against deep shade'),
  books: print('books', 'Red books', '2025', 'A silvered bowl on three old red books, in the last sun'),
  belfry: print('belfry', 'Belfry', '2024', 'A white clapboard belfry with a wooden cross, under an oak'),
  roses: print('roses', 'Roses', '2024', 'Pink roses leaning on a white fence post in full sun'),
  lawn: print('lawn', 'Lawn', '2017', 'A shaded lawn below a long white pergola, with steps up to it'),
  columns: print('columns', 'Columns', '2017', 'Two rows of white columns leading to a statue in a hedge'),
  fruit: print('fruit', 'Green fruit', '2010', 'A round green fruit, wet, hanging over the grass beside a terracotta pot'),
  blossom: print('blossom', 'Blossom', '2013', 'White blossom on a dark twig against a pale sky'),
  rose: print('rose', 'Rose', '2013', 'One open pink rose in the sun, deep green behind it'),
  rug: print('rug', 'Holmes again', '2024', 'Holmes lying over a red Persian rug, the morning sun split into colors beside him'),
  hall: print('hall', 'Hall', '2013', 'A high room with dark timber arches and a tall round-headed window'),
  lilies: print('lilies', 'Lilies', '2011', 'Two white water lilies on black water'),
  lake: print('lake', 'Lake', '2017', 'White and rose clouds standing over a still lake'),
  lions: print('lions', 'Lions', '2011', 'Stone lions around the foot of a fountain, each pouring water'),
  hills: print('hills', 'Hills', '2015', 'White clouds over dry hills and a line of snow on the mountains'),
  friends: print('friends', 'Three friends', '2015', 'Three friends from behind, arms across each other\u2019s shoulders, walking into white dunes at sunset'),
  field: print('red-field', 'Red field', '2015', 'A red ploughed field to the horizon at first light'),
} satisfies Record<string, Print>;

/** On About only: John, and two prints from the family album (not his photographs). */
export const FAMILY = {
  john: print('portrait', 'John D. Williams', '', 'John D. Williams, black and white portrait'),
  veranda: print('veranda', 'Veranda', '2025', 'John D. Williams seated on the floor of a dark room, looking out at a garden'),
  tractor: print('tractor', 'My grandfather', '', 'A man in a polo shirt on a blue Ford tractor, smiling, trees behind him'),
  windmill: print('windmill', 'Windmill', '', 'A windmill between two trees in evening light'),
} satisfies Record<string, Print>;

export const srcset = (f: File, ext: 'avif' | 'webp') => cut[f].w.map((w) => `/images/summer/${f}-${w}.${ext} ${w}w`).join(', ');
export const src = (f: File) => ({ src: `/images/summer/${f}-${cut[f].w[cut[f].w.length - 1]}.webp`, width: cut[f].r[0], height: cut[f].r[1] });
export const ratio = (f: File) => cut[f].r[0] / cut[f].r[1];
