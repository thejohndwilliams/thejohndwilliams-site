/**
 * The bodies of work (John, 2026-12-28, roadmap 2): photographs that belong
 * together, with a name, a place and a date. Four so far. Every
 * photograph carries the minute it was taken, and a body hangs in the order of
 * the clock, whatever the day; the first photograph opens the page and is not
 * hung twice.
 *
 * Times are local to the place. The camera stayed on Texas time in Japan; the
 * fourteen hours were added and checked against his telephone's own record.
 * "Saga" is the district; the temple is Rokuoin (John, 2026-12-28).
 */
import type { FrontRow } from './front-room';

export interface Plate {
  file: string;
  /** Local time, to the minute: 2025-08-02T13:35. */
  taken: string;
  /** Only where a body has more than one place. */
  place?: string;
}
export interface Body {
  slug: string;
  title: string;
  place: string;
  when: string;
  /** One to three plain sentences. Facts only (docs/DESIGN.md, "Captions"). */
  words: string;
  /** Days differ, so a caption names the day as well as the minute. */
  dated?: boolean;
  opens: string;
  plates: Plate[];
  /** Photographs that share a screen. Tall ones only. */
  pairs?: [string, string][];
}

export const BODIES: Body[] = [
  {
    slug: 'black-sky',
    title: 'Black Sky',
    place: 'Texas',
    when: 'July to October 2025',
    words: 'Clouds, photographed in daylight. The sky was blue. It is printed black.',
    dated: true,
    opens: '7r52326',
    plates: [
      { file: '7r52480', taken: '2025-10-03T11:42' },
      { file: '7r52256', taken: '2025-07-27T12:58' },
      { file: '7r52257', taken: '2025-07-27T12:58' },
      { file: '7r52258', taken: '2025-07-27T12:58' },
      { file: '7r52261', taken: '2025-07-27T12:58' },
      { file: '7r52263', taken: '2025-07-27T12:59' },
      { file: '7r52314', taken: '2025-08-02T13:33' },
      { file: '7r52322', taken: '2025-08-02T13:34' },
      { file: '7r52324', taken: '2025-08-02T13:34' },
      { file: '7r52326', taken: '2025-08-02T13:35' },
      { file: '7r52474', taken: '2025-09-19T13:50' },
      { file: '7r52337', taken: '2025-08-03T14:04' },
      { file: '7r52268', taken: '2025-07-27T15:31' },
    ],
    pairs: [['7r52256', '7r52257'], ['7r52322', '7r52324'], ['7r52474', '7r52337']],
  },
  {
    slug: 'after-dark',
    title: 'After Dark',
    place: 'Tokyo and Kyoto',
    when: 'October 2025',
    words: 'Six evenings, hung by the clock as one, and the morning after.',
    opens: 'dscf0655',
    plates: [
      { file: 'dscf0573', taken: '2025-10-10T17:20', place: 'Kyoto' },
      { file: 'dscf0650', taken: '2025-10-10T17:41', place: 'Kyoto' },
      { file: 'dscf0655', taken: '2025-10-10T17:43', place: 'Kyoto' },
      { file: 'dscf1145', taken: '2025-10-12T17:54', place: 'Kyoto' },
      { file: 'dscf1149', taken: '2025-10-12T18:07', place: 'Kyoto' },
      { file: 'dscf1151', taken: '2025-10-12T18:08', place: 'Kyoto' },
      { file: 'dscf1156', taken: '2025-10-12T18:09', place: 'Kyoto' },
      { file: 'dscf1161', taken: '2025-10-12T18:12', place: 'Kyoto' },
      { file: 'dscf1162', taken: '2025-10-12T18:12', place: 'Kyoto' },
      { file: 'dscf1163', taken: '2025-10-12T18:13', place: 'Kyoto' },
      { file: 'dscf0528', taken: '2025-10-09T18:51', place: 'Tokyo' },
      { file: 'dscf0403', taken: '2025-10-07T18:56', place: 'Tokyo' },
      { file: 'dscf1170', taken: '2025-10-12T19:22', place: 'Kyoto' },
      { file: 'dscf1172', taken: '2025-10-12T19:22', place: 'Kyoto' },
      { file: 'dscf0312', taken: '2025-10-06T19:48', place: 'Tokyo' },
      { file: 'dscf0322', taken: '2025-10-06T19:53', place: 'Tokyo' },
      { file: 'dscf0671', taken: '2025-10-10T20:12', place: 'Kyoto' },
      { file: 'dscf0331', taken: '2025-10-06T20:20', place: 'Tokyo' },
      { file: 'dscf0423', taken: '2025-10-07T21:56', place: 'Tokyo' },
      { file: 'dscf0426', taken: '2025-10-07T21:56', place: 'Tokyo' },
      { file: 'dscf0427', taken: '2025-10-07T21:56', place: 'Tokyo' },
      { file: 'dscf0432', taken: '2025-10-07T21:57', place: 'Tokyo' },
      { file: 'dscf0985', taken: '2025-10-11T23:05', place: 'Kyoto' },
      { file: 'dscf1192', taken: '2025-10-13T07:48', place: 'Kyoto' },
    ],
    pairs: [['dscf0573', 'dscf0650'], ['dscf1151', 'dscf1156'], ['dscf1161', 'dscf1162'], ['dscf0528', 'dscf0403'], ['dscf0312', 'dscf0322'], ['dscf0423', 'dscf0426']],
  },
  {
    slug: 'noon-saga',
    title: 'Noon, Saga',
    place: 'Kyoto',
    when: 'October 11, 2025',
    words: 'Thirty-eight minutes at Rokuoin, a temple in Saga, on the west side of the city.',
    opens: 'dscf0829-veranda',
    plates: [
      { file: 'dscf0829-veranda', taken: '2025-10-11T12:23' },
      { file: 'dscf0842', taken: '2025-10-11T12:31' },
      { file: 'dscf0846', taken: '2025-10-11T12:32' },
      { file: 'dscf0862', taken: '2025-10-11T12:38' },
      { file: 'dscf0895', taken: '2025-10-11T12:55' },
      { file: 'dscf0904', taken: '2025-10-11T13:01' },
    ],
    pairs: [['dscf0842', 'dscf0846']],
  },
  {
    slug: 'elephant-ear',
    title: 'Elephant Ear',
    place: 'Texas',
    when: 'August 2023 to January 2026',
    words: 'The leaf of a common garden plant, photographed after rain and in low sun.',
    dated: true,
    opens: 'dscf0173',
    plates: [
      { file: '7r51718', taken: '2024-08-26T11:09' },
      { file: 'dscf0130', taken: '2025-09-21T11:46' },
      { file: 'dscf0133', taken: '2025-09-21T11:47' },
      { file: 'dscf0141', taken: '2025-09-21T12:09' },
      { file: 'dscf0144', taken: '2025-09-21T12:10' },
      { file: 'dscf0147', taken: '2025-09-21T12:11' },
      // The camera was still on summer time that January: an hour comes off.
      { file: 'dscf1617', taken: '2026-01-24T14:25' },
      { file: 'dscf0173', taken: '2025-09-21T15:25' },
      { file: 'dscf0174', taken: '2025-09-21T15:25' },
      { file: 'dscf1639', taken: '2026-01-24T15:32' },
      { file: '7r51018-enhanced-sr', taken: '2023-08-20T18:58' },
      { file: '7r51021', taken: '2023-08-20T19:00' },
      { file: '7r51024-enhanced-sr', taken: '2023-08-20T19:00' },
      { file: '7r51025-enhanced-sr', taken: '2023-08-20T19:01' },
      { file: 'dscf0246', taken: '2025-09-28T19:04' },
      { file: 'dscf0252', taken: '2025-09-28T19:10' },
    ],
    pairs: [['dscf0130', 'dscf0133'], ['dscf0141', 'dscf0144'], ['dscf0147', 'dscf1617'], ['dscf0246', 'dscf0252']],
  },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "1:35 pm" */
export function clock(taken: string): string {
  const [h, m] = taken.slice(11).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
/** "August 2" */
export const day = (taken: string): string => `${MONTHS[Number(taken.slice(5, 7)) - 1]} ${Number(taken.slice(8, 10))}`;
/** "2025", or "2023 to 2026": the years a body was made in. */
export function years(body: Body): string {
  const y = body.plates.map((p) => p.taken.slice(0, 4)).sort();
  return y[0] === y.at(-1) ? y[0] : `${y[0]} to ${y.at(-1)}`;
}
/** Minutes since noon, so an evening runs on through midnight into the morning. */
export function minute(taken: string, from = 0): number {
  const [h, m] = taken.slice(11).split(':').map(Number);
  return (h * 60 + m - from + 1440) % 1440;
}
export const bodyOf = (file: string): Body | undefined => BODIES.find((b) => b.plates.some((p) => p.file === file));

/** The hanging order, as rows for the wall: everything but the opener. */
export function wallOf(body: Body): FrontRow[] {
  const rows: FrontRow[] = [];
  const paired = new Map((body.pairs ?? []).flatMap((p) => [[p[0], p], [p[1], p]] as const));
  for (const { file } of body.plates) {
    if (file === body.opens) continue;
    const pair = paired.get(file);
    if (!pair) rows.push({ hang: 'full', files: [file] });
    else if (pair[0] === file) rows.push({ hang: 'pair', files: [...pair] });
  }
  return rows;
}
