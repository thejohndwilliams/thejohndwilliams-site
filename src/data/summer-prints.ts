/**
 * Every photograph in Summer, once: its title, its year and what is in it.
 * All carry one grade (docs/DESIGN.md, "Summer"). Titles name the thing; the
 * year is the year it was taken. Nothing else is claimed. A photograph hangs in
 * one place in all of Summer (John, 2026-12-29: "some of the images are still
 * repetitive"); a test holds this.
 */
import cut from './summer.json';

export type File = keyof typeof cut;
export interface Print { file: File; name: string; year: string; alt: string }

const print = (id: string, name: string, year: string, alt: string): Print => ({ file: `print-${id}` as File, name, year, alt });
export const PRINTS = {
  // Home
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
  // Photography opens here
  lawn: print('lawn', 'Lawn', '2017', 'A shaded lawn below a long white pergola, with steps up to it'),
  // Photography
  peacock: print('peacock', 'Peacock', '2011', 'A peacock in full sun, turned to the right, willows behind it'),
  path: print('path', 'Path', '2017', 'A flagstone path through deep green trees to a small arched bridge'),
  magnolia: print('magnolia', 'Magnolia', '2025', 'One pink magnolia opening on a bare branch'),
  pergola: print('pergola', 'Pergola', '2017', 'A long white pergola on white columns, hung with vines and iron lanterns, against a summer sky'),
  boxwood: print('boxwood', 'Boxwood', '2012', 'A stone walk between boxwood in clay pots, leading to a clipped garden and a flight of steps'),
  cottage: print('cottage', 'Cottage', '2012', 'A white cottage with a cedar shingle roof, flower beds and a green footbridge before it'),
  hall: print('hall', 'Hall', '2013', 'A high room with dark timber arches and a tall round-headed window'),
  herringbone: print('herringbone', 'Herringbone', '2025', 'A small long-haired dog asleep in a herringbone wool throw'),
  court: print('court', 'Court', '2014', 'A bronze and stone fountain throwing water up against a wall of ivy'),
  pool: print('pool', 'Pool', '2026', 'A pool terrace above the sea: linen cabanas, white umbrellas and palms in the last sun'),
  harbor: print('harbor', 'Harbor', '2023', 'White yachts along a harbor under a bare desert hill, deep blue water before them'),
  canyon: print('canyon', 'Canyon', '2016', 'The Grand Canyon, sun on the far walls under high clouds'),
  oaks: print('oaks', 'Shade', '2012', 'A wide mown lawn under spreading trees, someone lying in the grass far off'),
  watchtower: print('watchtower', 'Watchtower', '2016', 'A round stone watchtower against a blue sky with white clouds'),
  // Work
  neff: print('neff', 'Pat Neff Hall', '2024', 'Pat Neff Hall at Baylor: a gold dome over a white bell tower, brick and white columns below, trees on both sides'),
  // Beyond
  lake: print('lake', 'Lake', '2017', 'White and rose clouds standing over a still lake'),
  columns: print('columns', 'Columns', '2017', 'Two rows of white columns leading to a statue in a hedge'),
  lily: print('lily', 'Lily', '2011', 'One white water lily among green pads in the sun'),
  quilt: print('quilt', 'Blue and white', '2019', 'Holmes, a black and white dog, on his back on blue and white cotton'),
  cedar: print('cedar', 'Rafters', '2017', 'Looking up into an octagonal timber roof: cedar rafters and slats, a lantern hanging against blue sky'),
  field: print('ploughed', 'Red field', '2015', 'A red ploughed field to the horizon at first light'),
} satisfies Record<string, Print>;

/** On About only: John, one print from the family album, and White Sands, which is his photograph. */
export const FAMILY = {
  boardwalk: print('boardwalk', 'Boardwalk', '', 'John D. Williams in sunglasses, leaning on the rail of a boardwalk over green dunes, white clouds along the horizon'),
  judge: print('judge', 'Baylor', '2024', 'John D. Williams in cap and gown beside the bronze statue of Judge Baylor on pink granite, roses and the gold dome of Pat Neff Hall behind'),
  tractor: print('tractor', 'My father', '', 'A man in a polo shirt on a blue Ford tractor, smiling, trees behind him'),
  veranda: print('veranda', 'Veranda', '2025', 'John D. Williams seated on the floor of a dark room, looking out at a garden'),
  sands: print('sands', 'White Sands', '2015', 'One person standing far off on a white dune under a pale, wide sky'),
} satisfies Record<string, Print>;

export const srcset = (f: File, ext: 'avif' | 'webp') => cut[f].w.map((w) => `/images/summer/${f}-${w}.${ext} ${w}w`).join(', ');
export const src = (f: File) => ({ src: `/images/summer/${f}-${cut[f].w[cut[f].w.length - 1]}.webp`, width: cut[f].r[0], height: cut[f].r[1] });
