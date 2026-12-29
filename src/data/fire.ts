/**
 * The light itself, third design (John, 2026-12-28: the first two were not
 * about light; he then exported these). One fire on one night, four of the
 * photographs he took of it in thirty-two seconds. The seconds are the
 * telephone's own, kept in each file; the clock was on Texas time.
 */
export interface Flame { file: string; taken: string; alt: string }
export const FLAMES: Flame[] = [
  { file: 'img-0488', taken: '2017-02-04T23:09:40', alt: 'A sofa on fire, seen from its end, the flames leaning left' },
  { file: 'img-0491', taken: '2017-02-04T23:10:06', alt: 'The sofa from the front, burning along its whole length' },
  { file: 'img-0494', taken: '2017-02-04T23:10:08', alt: 'Flame rising from the right arm past the top of the frame' },
  { file: 'img-0498', taken: '2017-02-04T23:10:12', alt: 'The sofa from farther back, the fire blown to the right' },
];
/** "11:09:39 pm" */
export const second = (taken: string): string => {
  const [h, m, s] = taken.slice(11).split(':');
  return `${Number(h) % 12 || 12}:${m}:${s} ${Number(h) < 12 ? 'am' : 'pm'}`;
};
