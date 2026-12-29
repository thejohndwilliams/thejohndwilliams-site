/**
 * The hour (roadmap 2, stage 2; John, 2026-12-28). Home opens on the
 * photograph whose minute is nearest the visitor's own, whatever the day, and
 * says so in one line. The clock of each is the clock of the place.
 *
 * Which clocks are trusted, and why: the Sony keeps Texas time. The Fuji kept
 * Texas summer time in Japan (fourteen hours were added, checked against his
 * telephone) and through the winter that followed: its evenings in Hawaii end
 * an hour after the sky does, so an hour comes off anything between November
 * 2025 and March 2026. Files that carry only the date of an export are not
 * here. "Two clouds" looks like night and was taken at 3:31 in the afternoon;
 * it hangs where its clock puts it.
 */
export interface Hour {
  /** A photograph in the archive. */
  photo: string;
  /** Local time, to the minute. */
  taken: string;
  place: string;
  /** An upright photograph shows its middle in a wide window (scripts/build-wide-crops.mjs). */
  wide?: string;
}

export const HOURS: Hour[] = [
  { photo: 'dscf0458', taken: '2025-10-09T05:32', place: 'Tokyo' },
  { photo: 'dscf1192', taken: '2025-10-13T07:48', place: 'Kyoto', wide: 'dscf1192-wide' },
  // Was the eclipse at 10:56 (John, 2026-12-29: "this is a weaker photo").
  { photo: '7r51718', taken: '2024-08-26T11:09', place: 'Texas' },
  { photo: 'dscf0829-veranda', taken: '2025-10-11T12:23', place: 'Kyoto' },
  { photo: '7r52326', taken: '2025-08-02T13:35', place: 'Texas' },
  { photo: '7r51789', taken: '2024-09-15T14:34', place: 'Texas' },
  { photo: 'dscf0173', taken: '2025-09-21T15:25', place: 'Texas' },
  { photo: '7r52268', taken: '2025-07-27T15:31', place: 'Texas' },
  { photo: 'dscf1088', taken: '2025-10-12T17:24', place: 'Kyoto' },
  { photo: 'dscf0655', taken: '2025-10-10T17:43', place: 'Kyoto' },
  { photo: '7r51021', taken: '2023-08-20T19:00', place: 'Texas' },
  { photo: 'dscf1170', taken: '2025-10-12T19:22', place: 'Kyoto' },
  { photo: 'dscf1324', taken: '2025-10-13T21:24', place: 'Osaka' },
  { photo: 'dscf0985', taken: '2025-10-11T23:05', place: 'Kyoto', wide: 'dscf0985-wide' },
];

/** The photograph in the markup: the first paint, and the whole page without script. */
export const FIRST = '7r52326';

const minuteOf = (taken: string): number => Number(taken.slice(11, 13)) * 60 + Number(taken.slice(14, 16));

/** Nearest on the clock face, so 2 am belongs to the night before it. */
export function nearest<T extends { at: number }>(hours: T[], now: number): T {
  const far = (h: T) => { const d = Math.abs(h.at - now); return Math.min(d, 1440 - d); };
  return hours.reduce((a, b) => (far(b) < far(a) ? b : a));
}

export const hoursAt = HOURS.map((h) => ({ ...h, at: minuteOf(h.taken) }));
