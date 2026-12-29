import { BODIES } from './bodies';

/** The rooms that roll through the opening of Home, after the photograph of the hour. */
export interface Room { slug: string; name: string; say: string; wide: string; tall: string; alt: string }
const room = (slug: string, wide: string, tall: string, alt: string): Room => {
  const b = BODIES.find((x) => x.slug === slug)!;
  return { slug, name: b.title, say: `${b.place}, ${b.when}. ${b.plates.length} photographs.`, wide, tall, alt };
};
export const ROOMS: Room[] = [
  room('after-dark', 'dscf0655', 'dscf0671', 'Paper screens and lanterns lit at night in Kyoto'),
  room('black-sky', '7r52326', '7r52324', 'White cloud, the sky printed black'),
  room('noon-saga', 'dscf0829-veranda', 'dscf0842', 'A garden seen from inside a dark temple room'),
  room('elephant-ear', 'dscf0173', 'dscf0144', 'A wet elephant ear leaf in deep shade'),
];
export const WHO = 'Operations, risk and controls. Fine-art photographer.';
