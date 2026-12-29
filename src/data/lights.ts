/**
 * The light itself, fourth design (John, 2026-12-28: one fire was a good
 * direction, but the photographs were too alike and it "cant be singular").
 * Ten kinds of light, from the one everybody can point at to one with no
 * source left in the picture. Each is named by what gives the light, and the
 * last by the only thing in it. Years come from the camera's own record.
 */
export interface Light {
  name: string;
  /** What gives the light. */
  says: string;
  year: string;
  /** What the photograph shows, for someone who cannot see it. */
  alt: string;
  w: number;
  h: number;
  /** On a wide screen: fills it, or hangs at a share of its height. */
  hang: 'fill' | number;
  /** Where it stands in the room that is left, across and down, 0 to 1. */
  at: [number, number];
}
export const LIGHTS: Light[] = [
  { name: 'sun', says: 'The sun', year: '2017', alt: 'The sun half set behind a dark horizon, the sky red', w: 2400, h: 1594, hang: 'fill', at: [0.5, 0.8] },
  { name: 'moon', says: 'The moon', year: '2010', alt: 'The moon behind thin cloud, with a gray ring of light around it', w: 2400, h: 1594, hang: 'fill', at: [0.5, 0.5] },
  { name: 'lightning', says: 'Lightning', year: '2024', alt: 'Lightning behind a bank of cloud, over trees and a power pylon', w: 1152, h: 2048, hang: 0.88, at: [0.74, 0.5] },
  { name: 'fire', says: 'Fire', year: '2017', alt: 'A sofa burning at night, flame rising from its right arm', w: 2400, h: 1800, hang: 'fill', at: [0.5, 1] },
  { name: 'firework', says: 'A firework', year: '2017', alt: 'The falling sparks of a firework, drawn into threads by a long exposure', w: 1638, h: 2048, hang: 1, at: [0, 0.5] },
  { name: 'water', says: 'Lamps under water', year: '2012', alt: 'Blue and orange lamps under moving water at night', w: 2400, h: 1679, hang: 'fill', at: [0.5, 0.55] },
  { name: 'lamp', says: 'A lamp', year: '2025', alt: 'A small wall lamp beside a long paper screen', w: 1349, h: 2400, hang: 1, at: [0.8, 0.5] },
  { name: 'window', says: 'A window', year: '2017', alt: 'A small window at the end of a bare room, blue sky in it', w: 2048, h: 1512, hang: 'fill', at: [0.5, 0.5] },
  { name: 'skylight', says: 'A skylight', year: '2015', alt: 'Daylight falling from a shaft in a timber ceiling onto old brick', w: 2000, h: 1125, hang: 0.7, at: [0.5, 0.42] },
  { name: 'light', says: 'Light', year: '2026', alt: 'Bands of light on a dark wall', w: 1348, h: 2400, hang: 'fill', at: [0.5, 0.3] },
];
